import json
import threading
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

import adsk.core
import adsk.fusion

PORT = 27184
EVENT_ID = "CadPilotTelemetryRequest"

_app = None
_custom_event = None
_handler = None
_server = None
_server_thread = None
_handlers = []

_pending_lock = threading.Lock()
_pending_requests = {}


def _pt3_to_screen(vp, pt):
    try:
        v = vp.modelToViewSpace(pt)
        s = vp.viewToScreen(v)
        return [round(s.x, 1), round(s.y, 1)]
    except Exception:
        return None


def _mm(val_cm):
    return round(val_cm * 10.0, 2)


def _collect_telemetry(custom_points):
    app = adsk.core.Application.get()
    ui = app.userInterface
    vp = app.activeViewport
    doc = app.activeDocument
    design = adsk.fusion.Design.cast(app.activeProduct)
    root = design.rootComponent if design else None

    vp_info = None
    if vp:
        tl = vp.viewToScreen(adsk.core.Point2D.create(0, 0))
        br = vp.viewToScreen(adsk.core.Point2D.create(vp.width, vp.height))
        vp_info = {
            "width": vp.width,
            "height": vp.height,
            "screenTopLeft": [round(tl.x, 1), round(tl.y, 1)],
            "screenBottomRight": [round(br.x, 1), round(br.y, 1)],
            "originScreen": _pt3_to_screen(vp, adsk.core.Point3D.create(0, 0, 0)),
            "xyPlaneScreen": _pt3_to_screen(vp, adsk.core.Point3D.create(2.5, 2.5, 0)),
            "xzPlaneScreen": _pt3_to_screen(vp, adsk.core.Point3D.create(2.5, 0, 2.5)),
            "yzPlaneScreen": _pt3_to_screen(vp, adsk.core.Point3D.create(0, 2.5, 2.5)),
        }

    active_edit = app.activeEditObject
    active_edit_type = active_edit.objectType if active_edit else None
    is_in_sketch = active_edit_type == "adsk::fusion::Sketch"
    active_sketch_info = None

    sketches = []
    if root:
        for i in range(root.sketches.count):
            sk = root.sketches.item(i)
            profiles = []
            for p_idx in range(sk.profiles.count):
                prof = sk.profiles.item(p_idx)
                bb = prof.boundingBox
                cx = (bb.minPoint.x + bb.maxPoint.x) / 2.0
                cy = (bb.minPoint.y + bb.maxPoint.y) / 2.0
                cz = (bb.minPoint.z + bb.maxPoint.z) / 2.0
                t_center = adsk.core.Point3D.create(cx, cy, cz)
                try:
                    t_center.transformBy(sk.transform)
                except Exception:
                    pass
                profiles.append(
                    {
                        "sizeMm": [
                            _mm(bb.maxPoint.x - bb.minPoint.x),
                            _mm(bb.maxPoint.y - bb.minPoint.y),
                            _mm(bb.maxPoint.z - bb.minPoint.z),
                        ],
                        "centerScreen": _pt3_to_screen(vp, t_center) if vp else None,
                    }
                )
            s_obj = {
                "name": sk.name,
                "curveCount": sk.sketchCurves.count,
                "lineCount": sk.sketchCurves.sketchLines.count,
                "circleCount": sk.sketchCurves.sketchCircles.count,
                "arcCount": sk.sketchCurves.sketchArcs.count,
                "splineCount": (
                    sk.sketchCurves.sketchFittedSplines.count
                    + sk.sketchCurves.sketchFixedSplines.count
                    + sk.sketchCurves.sketchControlPointSplines.count
                ),
                "dimensionCount": sk.sketchDimensions.count,
                "profileCount": sk.profiles.count,
                "isFullyConstrained": bool(sk.isFullyConstrained),
                "profiles": profiles[:8],
            }
            sketches.append(s_obj)
            if is_in_sketch and active_edit == sk:
                active_sketch_info = s_obj

    bodies = []
    if root:
        for i in range(root.bRepBodies.count):
            b = root.bRepBodies.item(i)
            bb = b.boundingBox
            center = adsk.core.Point3D.create(
                (bb.minPoint.x + bb.maxPoint.x) / 2.0,
                (bb.minPoint.y + bb.maxPoint.y) / 2.0,
                (bb.minPoint.z + bb.maxPoint.z) / 2.0,
            )
            top_center = adsk.core.Point3D.create(
                (bb.minPoint.x + bb.maxPoint.x) / 2.0,
                (bb.minPoint.y + bb.maxPoint.y) / 2.0,
                bb.maxPoint.z,
            )
            bodies.append(
                {
                    "name": b.name,
                    "isVisible": bool(b.isLightBulbOn),
                    "faceCount": b.faces.count,
                    "edgeCount": b.edges.count,
                    "volumeCm3": round(b.volume, 3) if b.volume else 0,
                    "sizeMm": [
                        _mm(bb.maxPoint.x - bb.minPoint.x),
                        _mm(bb.maxPoint.y - bb.minPoint.y),
                        _mm(bb.maxPoint.z - bb.minPoint.z),
                    ],
                    "centerScreen": _pt3_to_screen(vp, center) if vp else None,
                    "topFaceScreen": _pt3_to_screen(vp, top_center) if vp else None,
                }
            )

    timeline = []
    if design and design.timeline:
        for i in range(design.timeline.count):
            item = design.timeline.item(i)
            ent = item.entity
            ent_type = ent.objectType if ent else ""
            timeline.append(
                {
                    "index": i,
                    "name": item.name,
                    "entityType": ent_type,
                    "healthy": item.healthState
                    == adsk.fusion.FeatureHealthStates.HealthyFeatureHealthState,
                    "error": item.errorOrWarningMessage or "",
                }
            )

    custom_anchors = {}
    if isinstance(custom_points, dict):
        for key, pt in custom_points.items():
            if isinstance(pt, list) and len(pt) == 3:
                p3 = adsk.core.Point3D.create(pt[0] / 10.0, pt[1] / 10.0, pt[2] / 10.0)
                custom_anchors[key] = _pt3_to_screen(vp, p3) if vp else None

    intent_str = "unknown"
    if design:
        try:
            di = int(design.designIntent)
            intent_str = {0: "part", 1: "assembly", 2: "hybrid"}.get(di, "unknown")
        except Exception:
            pass

    return {
        "ok": True,
        "version": app.version,
        "docName": doc.name if doc else "",
        "workspace": ui.activeWorkspace.name if ui and ui.activeWorkspace else "",
        "units": design.fusionUnitsManager.defaultLengthUnits if design else "mm",
        "designIntent": intent_str,
        "isInSketch": is_in_sketch,
        "activeEditType": active_edit_type,
        "viewport": vp_info,
        "activeSketch": active_sketch_info,
        "sketches": sketches,
        "bodies": bodies,
        "timeline": timeline,
        "customAnchors": custom_anchors,
    }


class _TelemetryEventHandler(adsk.core.CustomEventHandler):
    def __init__(self):
        super().__init__()

    def notify(self, args: adsk.core.CustomEventArgs):
        req_id = None
        try:
            payload = json.loads(args.additionalInfo or "{}")
            req_id = payload.get("reqId")
            anchors = payload.get("anchors") or {}
            data = _collect_telemetry(anchors)
        except Exception as exc:
            data = {"ok": False, "error": str(exc)}

        if req_id:
            with _pending_lock:
                entry = _pending_requests.get(req_id)
                if entry is not None:
                    entry["data"] = data
                    entry["event"].set()


class _BridgeHandler(BaseHTTPRequestHandler):
    def log_message(self, format, *args):
        return

    def _send_json(self, status, data):
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path == "/health":
            self._send_json(200, {"ok": True, "addin": "CadPilotBridge", "port": PORT})
            return

        if parsed.path == "/telemetry":
            qs = parse_qs(parsed.query)
            anchors = {}
            if "anchors" in qs and qs["anchors"]:
                try:
                    anchors = json.loads(qs["anchors"][0])
                except Exception:
                    anchors = {}

            req_id = str(uuid.uuid4())
            evt = threading.Event()
            with _pending_lock:
                _pending_requests[req_id] = {"event": evt, "data": None}

            try:
                _app.fireCustomEvent(
                    EVENT_ID,
                    json.dumps({"reqId": req_id, "anchors": anchors}, ensure_ascii=False),
                )
                if not evt.wait(1.5):
                    self._send_json(504, {"ok": False, "error": "Fusion UI thread timeout"})
                    return
                with _pending_lock:
                    result = _pending_requests.get(req_id, {}).get("data")
                self._send_json(200, result or {"ok": False, "error": "Empty telemetry"})
            finally:
                with _pending_lock:
                    _pending_requests.pop(req_id, None)
            return

        self._send_json(404, {"ok": False, "error": "Not found"})


def run(context):
    global _app, _custom_event, _handler, _server, _server_thread
    _app = adsk.core.Application.get()
    try:
        try:
            _app.unregisterCustomEvent(EVENT_ID)
        except Exception:
            pass
        _custom_event = _app.registerCustomEvent(EVENT_ID)
        _handler = _TelemetryEventHandler()
        _custom_event.add(_handler)
        _handlers.append(_handler)

        _server = ThreadingHTTPServer(("127.0.0.1", PORT), _BridgeHandler)
        _server_thread = threading.Thread(target=_server.serve_forever, daemon=True)
        _server_thread.start()
    except Exception as exc:
        if _app and _app.userInterface:
            _app.userInterface.messageBox(f"CadPilotBridge failed to start:\n{exc}")


def stop(context):
    global _custom_event, _handler, _server, _server_thread
    try:
        if _server is not None:
            _server.shutdown()
            _server.server_close()
            _server = None
        _server_thread = None
    except Exception:
        pass

    try:
        if _custom_event and _handler:
            _custom_event.remove(_handler)
        _handlers.clear()
        _handler = None
        if _app:
            _app.unregisterCustomEvent(EVENT_ID)
        _custom_event = None
    except Exception:
        pass
