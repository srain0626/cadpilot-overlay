import type {
  ActiveCommandInfo,
  BodyTelemetry,
  DesignIntentKind,
  SketchTelemetry,
  TelemetryMode,
  TelemetrySnapshot,
  TimelineItemTelemetry,
  ViewportBounds
} from '../../shared/types'
import { FusionMcpClient } from './fusionMcpClient'

export type CustomPointMapMm = Record<string, [number, number, number]>

interface GeometryPayload {
  version?: string
  docName?: string
  workspace?: string
  units?: string
  designIntent?: DesignIntentKind
  isInSketch?: boolean
  activeEditType?: string | null
  viewport?: ViewportBounds | null
  activeSketch?: SketchTelemetry | null
  sketches?: SketchTelemetry[]
  bodies?: BodyTelemetry[]
  timeline?: TimelineItemTelemetry[]
  customAnchors?: Record<string, [number, number] | null>
}

const DEGRADED_WARNING =
  'Fusion 360 MCP 스크립트 누적 한도(~370회)로 3D 좌표/형상 출력이 비어 있습니다. Fusion 360 재시작 또는 CadPilot 애드인 설치로 영구 해결할 수 있습니다.'

function buildTelemetryScript(customPointsMm: CustomPointMapMm): string {
  const customJson = JSON.stringify(customPointsMm)
  return `import adsk.core, adsk.fusion, json

def _pt3_to_screen(vp, pt):
    try:
        v = vp.modelToViewSpace(pt)
        s = vp.viewToScreen(v)
        return [round(s.x, 1), round(s.y, 1)]
    except Exception:
        return None

def _mm(val_cm):
    return round(val_cm * 10.0, 2)

def run(_context: str):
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
            'width': vp.width,
            'height': vp.height,
            'screenTopLeft': [round(tl.x, 1), round(tl.y, 1)],
            'screenBottomRight': [round(br.x, 1), round(br.y, 1)],
            'originScreen': _pt3_to_screen(vp, adsk.core.Point3D.create(0, 0, 0)),
            'xyPlaneScreen': _pt3_to_screen(vp, adsk.core.Point3D.create(2.5, 2.5, 0)),
            'xzPlaneScreen': _pt3_to_screen(vp, adsk.core.Point3D.create(2.5, 0, 2.5)),
            'yzPlaneScreen': _pt3_to_screen(vp, adsk.core.Point3D.create(0, 2.5, 2.5)),
        }

    active_edit = app.activeEditObject
    active_edit_type = active_edit.objectType if active_edit else None
    is_in_sketch = active_edit_type == 'adsk::fusion::Sketch'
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
                profiles.append({
                    'sizeMm': [
                        _mm(bb.maxPoint.x - bb.minPoint.x),
                        _mm(bb.maxPoint.y - bb.minPoint.y),
                        _mm(bb.maxPoint.z - bb.minPoint.z),
                    ],
                    'centerScreen': _pt3_to_screen(vp, t_center) if vp else None
                })
            s_obj = {
                'name': sk.name,
                'curveCount': sk.sketchCurves.count,
                'lineCount': sk.sketchCurves.sketchLines.count,
                'circleCount': sk.sketchCurves.sketchCircles.count,
                'arcCount': sk.sketchCurves.sketchArcs.count,
                'splineCount': (
                    sk.sketchCurves.sketchFittedSplines.count
                    + sk.sketchCurves.sketchFixedSplines.count
                    + sk.sketchCurves.sketchControlPointSplines.count
                ),
                'dimensionCount': sk.sketchDimensions.count,
                'profileCount': sk.profiles.count,
                'isFullyConstrained': bool(sk.isFullyConstrained),
                'profiles': profiles[:8],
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
                (bb.minPoint.z + bb.maxPoint.z) / 2.0
            )
            top_center = adsk.core.Point3D.create(
                (bb.minPoint.x + bb.maxPoint.x) / 2.0,
                (bb.minPoint.y + bb.maxPoint.y) / 2.0,
                bb.maxPoint.z
            )
            bodies.append({
                'name': b.name,
                'isVisible': bool(b.isLightBulbOn),
                'faceCount': b.faces.count,
                'edgeCount': b.edges.count,
                'volumeCm3': round(b.volume, 3) if b.volume else 0,
                'sizeMm': [
                    _mm(bb.maxPoint.x - bb.minPoint.x),
                    _mm(bb.maxPoint.y - bb.minPoint.y),
                    _mm(bb.maxPoint.z - bb.minPoint.z),
                ],
                'centerMm': [
                    _mm(center.x),
                    _mm(center.y),
                    _mm(center.z),
                ],
                'centerScreen': _pt3_to_screen(vp, center) if vp else None,
                'topFaceScreen': _pt3_to_screen(vp, top_center) if vp else None,
            })

    timeline = []
    if design and design.timeline:
        for i in range(design.timeline.count):
            item = design.timeline.item(i)
            ent = item.entity
            ent_type = ent.objectType if ent else ''
            timeline.append({
                'index': i,
                'name': item.name,
                'entityType': ent_type,
                'healthy': item.healthState == adsk.fusion.FeatureHealthStates.HealthyFeatureHealthState,
                'error': item.errorOrWarningMessage or '',
            })

    custom_points = json.loads(${JSON.stringify(customJson)})
    custom_anchors = {}
    for key, pt in custom_points.items():
        if isinstance(pt, list) and len(pt) == 3:
            custom_anchors[key] = _pt3_to_screen(vp, adsk.core.Point3D.create(pt[0] / 10.0, pt[1] / 10.0, pt[2] / 10.0)) if vp else None

    intent_str = 'unknown'
    if design:
        try:
            di = int(design.designIntent)
            intent_str = {0: 'part', 1: 'assembly', 2: 'hybrid'}.get(di, 'unknown')
        except Exception:
            pass

    out = {
        'version': app.version,
        'docName': doc.name if doc else '',
        'workspace': ui.activeWorkspace.name if ui and ui.activeWorkspace else '',
        'units': design.fusionUnitsManager.defaultLengthUnits if design else 'mm',
        'designIntent': intent_str,
        'isInSketch': is_in_sketch,
        'activeEditType': active_edit_type,
        'viewport': vp_info,
        'activeSketch': active_sketch_info,
        'sketches': sketches,
        'bodies': bodies,
        'timeline': timeline,
        'customAnchors': custom_anchors,
    }
    print(json.dumps(out, ensure_ascii=False))
`
}

export function createEmptyTelemetry(
  error?: string,
  telemetryMode: TelemetryMode = 'offline',
  scriptCallsCount = 0
): TelemetrySnapshot {
  return {
    connected: false,
    telemetryMode,
    designIntent: 'unknown',
    scriptCallsCount,
    fusionVersion: '',
    docName: '',
    workspace: '',
    units: 'mm',
    isInSketch: false,
    activeEditType: null,
    activeCommand: null,
    viewport: null,
    activeSketch: null,
    sketches: [],
    bodies: [],
    timeline: [],
    customAnchors: {},
    timestamp: Date.now(),
    error
  }
}

export class TelemetryProbe {
  private readonly mcp: FusionMcpClient
  private readonly getCustomPoints: () => CustomPointMapMm
  private readonly shouldSlowPollInSketch: () => boolean
  private readonly onSnapshot: (snapshot: TelemetrySnapshot) => void
  private readonly addinUrl: string

  private timer: NodeJS.Timeout | null = null
  private stopped = true
  private paused = false
  private inFlight: Promise<TelemetrySnapshot> | null = null

  private latestSnapshot: TelemetrySnapshot = createEmptyTelemetry('Connecting...')
  private lastGeometryData: GeometryPayload | null = null
  private hasInitialGeometry = false
  private scriptStdoutExhausted = false
  private scriptCallsCount = 0
  private lastScriptAt = 0
  private wasMcpOffline = true

  private lastCommandId: string | null = null
  private lastCommandWasDefault = true
  private postCommitRefreshAt = 0
  private pendingGeometryRefresh = false
  private pendingForceRefresh = false

  constructor(
    mcp: FusionMcpClient,
    getCustomPoints: () => CustomPointMapMm,
    shouldSlowPollInSketch: () => boolean,
    onSnapshot: (snapshot: TelemetrySnapshot) => void,
    addinUrl = 'http://127.0.0.1:27184/telemetry'
  ) {
    this.mcp = mcp
    this.getCustomPoints = getCustomPoints
    this.shouldSlowPollInSketch = shouldSlowPollInSketch
    this.onSnapshot = onSnapshot
    this.addinUrl = addinUrl
  }

  public getLatest(): TelemetrySnapshot {
    return this.latestSnapshot
  }

  public start(): void {
    if (!this.stopped) return
    this.stopped = false
    void this.loop()
  }

  public stop(): void {
    this.stopped = true
    if (this.timer) {
      clearTimeout(this.timer)
      this.timer = null
    }
  }

  public setPaused(paused: boolean): void {
    this.paused = paused
  }

  public async requestGeometryRefresh(_reason: string, force = false): Promise<TelemetrySnapshot> {
    this.pendingGeometryRefresh = true
    if (force) {
      this.pendingForceRefresh = true
      this.scriptStdoutExhausted = false
    }
    return this.pollOnce(true, force)
  }

  private async tryFetchAddinTelemetry(customPoints: CustomPointMapMm): Promise<GeometryPayload | null> {
    try {
      const encoded = encodeURIComponent(JSON.stringify(customPoints))
      const resp = await fetch(`${this.addinUrl}?anchors=${encoded}`, {
        signal: AbortSignal.timeout(1200)
      })
      if (!resp.ok) return null
      const data = (await resp.json()) as GeometryPayload & { ok?: boolean }
      if (!data || typeof data !== 'object') return null
      if ('ok' in data && data.ok === false) return null
      return data
    } catch {
      return null
    }
  }

  private buildConnectedSnapshot(
    mode: TelemetryMode,
    activeCommand: ActiveCommandInfo | null,
    geom: GeometryPayload | null,
    geometryWarning?: string
  ): TelemetrySnapshot {
    return {
      connected: true,
      telemetryMode: mode,
      designIntent: geom?.designIntent ?? 'unknown',
      scriptCallsCount: this.scriptCallsCount,
      geometryWarning,
      fusionVersion: geom?.version ?? '',
      docName: geom?.docName ?? '',
      workspace: geom?.workspace ?? '',
      units: geom?.units ?? 'mm',
      isInSketch: Boolean(geom?.isInSketch),
      activeEditType: geom?.activeEditType ?? null,
      activeCommand,
      viewport: geom?.viewport ?? null,
      activeSketch: geom?.activeSketch ?? null,
      sketches: geom?.sketches ?? [],
      bodies: geom?.bodies ?? [],
      timeline: geom?.timeline ?? [],
      customAnchors: geom?.customAnchors ?? {},
      timestamp: Date.now()
    }
  }

  public async pollOnce(requestRefresh = false, forceRefresh = false): Promise<TelemetrySnapshot> {
    if (this.inFlight) {
      return this.inFlight
    }
    this.inFlight = this.pollOnceInternal(requestRefresh, forceRefresh).finally(() => {
      this.inFlight = null
    })
    return this.inFlight
  }

  private async pollOnceInternal(
    requestRefresh: boolean,
    forceRefresh: boolean
  ): Promise<TelemetrySnapshot> {
    const customPoints = this.getCustomPoints()
    const force = forceRefresh || this.pendingForceRefresh
    if (force) {
      this.scriptStdoutExhausted = false
    }

    // Priority 1: Official Fusion 360 Add-In (zero-leak continuous telemetry)
    const addinGeom = await this.tryFetchAddinTelemetry(customPoints)
    const cmdRes = await this.mcp.readActiveCommand()

    let activeCommand: ActiveCommandInfo | null = null
    if (cmdRes.ok && cmdRes.json && typeof cmdRes.json === 'object') {
      const c = cmdRes.json as Record<string, unknown>
      if ('commandId' in c) {
        activeCommand = {
          commandId: String(c.commandId ?? ''),
          commandName: String(c.commandName ?? ''),
          isDefaultCommand: Boolean(c.isDefaultCommand),
          tooltip: typeof c.tooltip === 'string' ? c.tooltip : undefined,
          inputs: Array.isArray(c.inputs) ? (c.inputs as ActiveCommandInfo['inputs']) : undefined
        }
      }
    }

    if (addinGeom) {
      this.wasMcpOffline = false
      this.scriptStdoutExhausted = false
      this.hasInitialGeometry = true
      this.pendingGeometryRefresh = false
      this.pendingForceRefresh = false
      this.lastGeometryData = addinGeom
      const snap = this.buildConnectedSnapshot('addin', activeCommand, addinGeom)
      this.latestSnapshot = snap
      this.onSnapshot(snap)
      return snap
    }

    // Priority 2: Smart Event-Driven MCP Fallback
    if (!cmdRes.ok) {
      this.wasMcpOffline = true
      const snap = createEmptyTelemetry(
        cmdRes.error || 'Fusion 360 MCP unreachable',
        'offline',
        this.scriptCallsCount
      )
      this.latestSnapshot = snap
      this.onSnapshot(snap)
      return snap
    }

    if (this.wasMcpOffline) {
      this.wasMcpOffline = false
      this.scriptStdoutExhausted = false
      this.hasInitialGeometry = false
    }

    const now = Date.now()
    const currCmdId = activeCommand?.commandId ?? ''
    const currIsDefault = activeCommand?.isDefaultCommand ?? true

    const commandChanged = this.lastCommandId !== null && this.lastCommandId !== currCmdId
    if (!this.lastCommandWasDefault && currIsDefault) {
      this.postCommitRefreshAt = now + 850
    }
    this.lastCommandId = currCmdId
    this.lastCommandWasDefault = currIsDefault

    const postCommitDue = this.postCommitRefreshAt > 0 && now >= this.postCommitRefreshAt
    if (postCommitDue) {
      this.postCommitRefreshAt = 0
    }

    const slowSketchDue =
      Boolean(this.lastGeometryData?.isInSketch) &&
      this.shouldSlowPollInSketch() &&
      now - this.lastScriptAt >= 5000

    const wantsGeometry =
      requestRefresh ||
      this.pendingGeometryRefresh ||
      !this.hasInitialGeometry ||
      commandChanged ||
      postCommitDue ||
      slowSketchDue

    const rateLimitOk = force || now - this.lastScriptAt >= 1500
    const canCallScript = force || (!this.scriptStdoutExhausted && rateLimitOk)

    let geometryWarning: string | undefined = this.scriptStdoutExhausted ? DEGRADED_WARNING : undefined

    if (wantsGeometry && canCallScript) {
      this.pendingGeometryRefresh = false
      this.pendingForceRefresh = false
      this.lastScriptAt = now
      this.scriptCallsCount += 1

      const scriptRes = await this.mcp.runReadOnlyScript(buildTelemetryScript(customPoints), 8000)
      if (scriptRes.ok) {
        const wrapper = scriptRes.json as { message?: string } | null
        const rawJson = wrapper && typeof wrapper.message === 'string' ? wrapper.message : scriptRes.text
        if (!rawJson || !rawJson.trim()) {
          this.scriptStdoutExhausted = true
          this.hasInitialGeometry = true
          geometryWarning = DEGRADED_WARNING
        } else {
          try {
            this.lastGeometryData = JSON.parse(rawJson) as GeometryPayload
            this.hasInitialGeometry = true
            this.scriptStdoutExhausted = false
            geometryWarning = undefined
          } catch (err) {
            geometryWarning = err instanceof Error ? err.message : 'Telemetry parse error'
          }
        }
      } else {
        geometryWarning = scriptRes.error || 'Fusion 360 스크립트 실행 오류'
      }
    }

    const mode: TelemetryMode = this.scriptStdoutExhausted ? 'degraded' : 'mcp_smart'
    const snap = this.buildConnectedSnapshot(mode, activeCommand, this.lastGeometryData, geometryWarning)
    this.latestSnapshot = snap
    this.onSnapshot(snap)
    return snap
  }

  private async loop(): Promise<void> {
    if (this.stopped) return
    if (!this.paused) {
      await this.pollOnce(false, false)
    }
    if (this.stopped) return
    const delayMs =
      this.latestSnapshot.telemetryMode === 'addin'
        ? 450
        : this.latestSnapshot.connected
          ? 600
          : 1800
    this.timer = setTimeout(() => {
      void this.loop()
    }, delayMs)
  }
}
