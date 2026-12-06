#!/usr/bin/env node

const MCP_URL = 'http://127.0.0.1:27182/mcp'

const FUSION_DEMO_SCRIPT = String.raw`
import adsk.core
import adsk.fusion
import json
import math
import time

def find_appearance(app, design, names):
    for name in names:
        existing = design.appearances.itemByName(name)
        if existing:
            return existing
    for name in names:
        for i in range(app.materialLibraries.count):
            lib = app.materialLibraries.item(i)
            ap = lib.appearances.itemByName(name)
            if ap:
                try:
                    return design.appearances.addByCopy(ap, name)
                except Exception:
                    return None
    return None

def apply_appearance(body, ap):
    if body and ap:
        try:
            body.appearance = ap
        except Exception:
            pass

def largest_profile(sketch):
    best = None
    best_area = -1.0
    for p in sketch.profiles:
        area = p.areaProperties().area
        if area > best_area:
            best_area = area
            best = p
    return best

def create_offset_plane(comp, offset_cm):
    pi = comp.constructionPlanes.createInput()
    pi.setByOffset(comp.xYConstructionPlane, adsk.core.ValueInput.createByReal(offset_cm))
    return comp.constructionPlanes.add(pi)

def extrude_distance(comp, profile_or_coll, dist_cm, op, participant=None):
    ei = comp.features.extrudeFeatures.createInput(profile_or_coll, op)
    ei.setDistanceExtent(False, adsk.core.ValueInput.createByReal(dist_cm))
    if participant:
        ei.participantBodies = participant
    return comp.features.extrudeFeatures.add(ei)

def world_angle_deg(occ):
    v = adsk.core.Vector3D.create(1.0, 0.0, 0.0)
    v.transformBy(occ.transform2)
    return math.degrees(math.atan2(v.y, v.x))

def run(_context: str):
    app = adsk.core.Application.get()
    doc = app.documents.add(adsk.core.DocumentTypes.FusionDesignDocumentType)
    design = adsk.fusion.Design.cast(app.activeProduct)
    design.designIntent = adsk.fusion.DesignIntentTypes.HybridDesignIntentType
    root = design.rootComponent

    ap_housing = find_appearance(app, design, ['알루미늄 - 피막 처리 거침(회색)', '알루미늄 - 새틴'])
    ap_steel = find_appearance(app, design, ['알루미늄 - 연마', '강철 - 새틴'])
    ap_red = find_appearance(app, design, ['알루미늄 - 피막 처리 광택(빨간색)', '아크릴(빨간색)'])
    ap_blue = find_appearance(app, design, ['알루미늄 - 피막 처리 광택(파란색)'])
    ap_clear = find_appearance(app, design, ['아크릴(선명)', '유리(선명)'])

    # 1. Housing + 11 Ring Pins (Grounded)
    occ_housing = root.occurrences.addNewComponent(adsk.core.Matrix3D.create())
    comp_housing = occ_housing.component
    comp_housing.name = '1_Housing_RingPins'
    occ_housing.isGrounded = True

    sk_h = comp_housing.sketches.add(comp_housing.xYConstructionPlane)
    sk_h.name = 'Housing_Base_Sketch'
    cc_h = sk_h.sketchCurves.sketchCircles
    cc_h.addByCenterRadius(adsk.core.Point3D.create(0, 0, 0), 3.5)
    cc_h.addByCenterRadius(adsk.core.Point3D.create(0, 0, 0), 0.5)
    for sx in (-1.55, 1.55):
        for sy in (-1.55, 1.55):
            cc_h.addByCenterRadius(adsk.core.Point3D.create(sx, sy, 0), 0.17)
    ext_h = extrude_distance(comp_housing, largest_profile(sk_h), 0.6, adsk.fusion.FeatureOperations.NewBodyFeatureOperation)
    housing_body = ext_h.bodies.item(0)
    housing_body.name = 'Housing_Base'
    apply_appearance(housing_body, ap_housing)

    pl_pins = create_offset_plane(comp_housing, 0.6)
    sk_pins = comp_housing.sketches.add(pl_pins)
    sk_pins.name = 'Ring_Pins_Sketch'
    cc_p = sk_pins.sketchCurves.sketchCircles
    R_pin = 2.8
    N_pins = 11
    for k in range(N_pins):
        ang = 2.0 * math.pi * k / N_pins
        cc_p.addByCenterRadius(adsk.core.Point3D.create(R_pin * math.cos(ang), R_pin * math.sin(ang), 0), 0.25)
    pin_profs = adsk.core.ObjectCollection.create()
    for p in sk_pins.profiles:
        pin_profs.add(p)
    ext_pins = extrude_distance(comp_housing, pin_profs, 1.0, adsk.fusion.FeatureOperations.NewBodyFeatureOperation)
    for idx in range(ext_pins.bodies.count):
        pb = ext_pins.bodies.item(idx)
        pb.name = f'RingPin_{idx + 1}'
        apply_appearance(pb, ap_steel)

    # 2. Input Shaft + Eccentric Cam (+1.5mm along +X)
    occ_cam = root.occurrences.addNewComponent(adsk.core.Matrix3D.create())
    comp_cam = occ_cam.component
    comp_cam.name = '2_Input_EccentricCam'

    pl_shaft = create_offset_plane(comp_cam, -0.4)
    sk_shaft = comp_cam.sketches.add(pl_shaft)
    sk_shaft.sketchCurves.sketchCircles.addByCenterRadius(adsk.core.Point3D.create(0, 0, 0), 0.25)
    ext_shaft = extrude_distance(comp_cam, sk_shaft.profiles.item(0), 2.0, adsk.fusion.FeatureOperations.NewBodyFeatureOperation)
    cam_body = ext_shaft.bodies.item(0)
    cam_body.name = 'Input_EccentricCam'

    pl_cam = create_offset_plane(comp_cam, 0.62)
    sk_cam = comp_cam.sketches.add(pl_cam)
    E = 0.15
    sk_cam.sketchCurves.sketchCircles.addByCenterRadius(adsk.core.Point3D.create(E, 0, 0), 0.60)
    extrude_distance(comp_cam, sk_cam.profiles.item(0), 0.80, adsk.fusion.FeatureOperations.JoinFeatureOperation, [cam_body])

    pl_cam_ind = create_offset_plane(comp_cam, 1.42)
    sk_cam_ind = comp_cam.sketches.add(pl_cam_ind)
    sk_cam_ind.sketchCurves.sketchCircles.addByCenterRadius(adsk.core.Point3D.create(0.45, 0, 0), 0.13)
    extrude_distance(comp_cam, sk_cam_ind.profiles.item(0), 0.25, adsk.fusion.FeatureOperations.JoinFeatureOperation, [cam_body])
    apply_appearance(cam_body, ap_red)

    # 3. Cycloidal Disc + 6801 Bearing Race (initially shifted +1.5mm along +X)
    mat_disc = adsk.core.Matrix3D.create()
    mat_disc.translation = adsk.core.Vector3D.create(E, 0.0, 0.0)
    occ_disc = root.occurrences.addNewComponent(mat_disc)
    comp_disc = occ_disc.component
    comp_disc.name = '3_Cycloidal_Disc'

    pl_disc = create_offset_plane(comp_disc, 0.62)
    sk_disc = comp_disc.sketches.add(pl_disc)
    sk_disc.name = 'Cycloidal_Disc_Sketch'
    pts = adsk.core.ObjectCollection.create()
    Rr_eff = 0.265
    samples = 120
    for i in range(samples):
        t = 2.0 * math.pi * i / samples
        cx = R_pin * math.cos(t) - E * math.cos(N_pins * t)
        cy = R_pin * math.sin(t) - E * math.sin(N_pins * t)
        dx = -R_pin * math.sin(t) + N_pins * E * math.sin(N_pins * t)
        dy = R_pin * math.cos(t) - N_pins * E * math.cos(N_pins * t)
        nlen = math.hypot(dx, dy)
        x = cx - Rr_eff * (dy / nlen)
        y = cy + Rr_eff * (dx / nlen)
        pts.add(adsk.core.Point3D.create(x, y, 0))
    spline = sk_disc.sketchCurves.sketchFittedSplines.add(pts)
    spline.isClosed = True

    cc_d = sk_disc.sketchCurves.sketchCircles
    cc_d.addByCenterRadius(adsk.core.Point3D.create(0, 0, 0), 1.05)
    for j in range(5):
        ang = 2.0 * math.pi * j / 5.0
        cc_d.addByCenterRadius(adsk.core.Point3D.create(1.7 * math.cos(ang), 1.7 * math.sin(ang), 0), 0.36)

    ext_disc = extrude_distance(comp_disc, largest_profile(sk_disc), 0.80, adsk.fusion.FeatureOperations.NewBodyFeatureOperation)
    disc_body = ext_disc.bodies.item(0)
    disc_body.name = 'Cycloidal_Disc'
    apply_appearance(disc_body, ap_blue)

    pl_brg = create_offset_plane(comp_disc, 0.77)
    sk_brg = comp_disc.sketches.add(pl_brg)
    sk_brg.sketchCurves.sketchCircles.addByCenterRadius(adsk.core.Point3D.create(0, 0, 0), 1.045)
    sk_brg.sketchCurves.sketchCircles.addByCenterRadius(adsk.core.Point3D.create(0, 0, 0), 0.605)
    ext_brg = extrude_distance(comp_disc, largest_profile(sk_brg), 0.50, adsk.fusion.FeatureOperations.NewBodyFeatureOperation)
    brg_body = ext_brg.bodies.item(0)
    brg_body.name = 'Bearing_6801_Race'
    apply_appearance(brg_body, ap_steel)

    # 4. Output Carrier (Clear Acrylic plate + 5 Output Pins + Angle Marker)
    occ_out = root.occurrences.addNewComponent(adsk.core.Matrix3D.create())
    comp_out = occ_out.component
    comp_out.name = '4_Output_Carrier'

    pl_out = create_offset_plane(comp_out, 1.46)
    sk_out = comp_out.sketches.add(pl_out)
    sk_out.sketchCurves.sketchCircles.addByCenterRadius(adsk.core.Point3D.create(0, 0, 0), 2.30)
    sk_out.sketchCurves.sketchCircles.addByCenterRadius(adsk.core.Point3D.create(0, 0, 0), 1.10)
    ext_out = extrude_distance(comp_out, largest_profile(sk_out), 0.50, adsk.fusion.FeatureOperations.NewBodyFeatureOperation)
    out_plate = ext_out.bodies.item(0)
    out_plate.name = 'Output_Carrier_Plate'
    apply_appearance(out_plate, ap_clear)

    sk_opins = comp_out.sketches.add(pl_out)
    for j in range(5):
        ang = 2.0 * math.pi * j / 5.0
        sk_opins.sketchCurves.sketchCircles.addByCenterRadius(adsk.core.Point3D.create(1.7 * math.cos(ang), 1.7 * math.sin(ang), 0), 0.20)
    opin_profs = adsk.core.ObjectCollection.create()
    for p in sk_opins.profiles:
        opin_profs.add(p)
    ext_opins = extrude_distance(comp_out, opin_profs, -0.80, adsk.fusion.FeatureOperations.NewBodyFeatureOperation)
    for idx in range(ext_opins.bodies.count):
        opb = ext_opins.bodies.item(idx)
        opb.name = f'OutputPin_{idx + 1}'
        apply_appearance(opb, ap_steel)

    pl_ind = create_offset_plane(comp_out, 1.96)
    sk_ind = comp_out.sketches.add(pl_ind)
    sk_ind.sketchCurves.sketchCircles.addByCenterRadius(adsk.core.Point3D.create(2.0, 0, 0), 0.25)
    ext_ind = extrude_distance(comp_out, sk_ind.profiles.item(0), 0.22, adsk.fusion.FeatureOperations.NewBodyFeatureOperation)
    ind_body = ext_ind.bodies.item(0)
    ind_body.name = 'Output_Angle_Marker'
    apply_appearance(ind_body, ap_red)

    # 5. Three Revolute As-Built Joints
    geom1 = adsk.fusion.JointGeometry.createByPoint(comp_cam.originConstructionPoint.createForAssemblyContext(occ_cam))
    ji1 = root.asBuiltJoints.createInput(occ_cam, occ_housing, geom1)
    ji1.setAsRevoluteJointMotion(adsk.fusion.JointDirections.ZAxisJointDirection)
    j1 = root.asBuiltJoints.add(ji1)
    j1.name = 'J1_Input_Cam'

    geom2 = adsk.fusion.JointGeometry.createByPoint(comp_disc.originConstructionPoint.createForAssemblyContext(occ_disc))
    ji2 = root.asBuiltJoints.createInput(occ_disc, occ_cam, geom2)
    ji2.setAsRevoluteJointMotion(adsk.fusion.JointDirections.ZAxisJointDirection)
    j2 = root.asBuiltJoints.add(ji2)
    j2.name = 'J2_Disc_On_Cam'

    geom3 = adsk.fusion.JointGeometry.createByPoint(comp_out.originConstructionPoint.createForAssemblyContext(occ_out))
    ji3 = root.asBuiltJoints.createInput(occ_out, occ_housing, geom3)
    ji3.setAsRevoluteJointMotion(adsk.fusion.JointDirections.ZAxisJointDirection)
    j3 = root.asBuiltJoints.add(ji3)
    j3.name = 'J3_Output_Carrier'

    # 6. Two 10:1 Motion Links
    mli1 = root.motionLinks.createInput(j1, j2)
    mli1.valueOne = adsk.core.ValueInput.createByString('360 deg')
    mli1.valueTwo = adsk.core.ValueInput.createByString('396 deg')
    mli1.isReversed = True
    ml1 = root.motionLinks.add(mli1)
    ml1.name = 'ML1_Cam_to_Disc_10to11'

    mli2 = root.motionLinks.createInput(j1, j3)
    mli2.valueOne = adsk.core.ValueInput.createByString('360 deg')
    mli2.valueTwo = adsk.core.ValueInput.createByString('36 deg')
    mli2.isReversed = True
    ml2 = root.motionLinks.add(mli2)
    ml2.name = 'ML2_Cam_to_Output_10to1'

    # 7. Self-check & Auto-Sign Calibration at J1 = +180 deg
    j1.jointMotion.rotationValue = math.radians(180.0)
    adsk.doEvents()

    disc_deg = world_angle_deg(occ_disc)
    if abs(disc_deg - (-18.0)) > 1.0:
        ml1.isReversed = not ml1.isReversed
        j1.jointMotion.rotationValue = math.radians(180.0)
        adsk.doEvents()
        disc_deg = world_angle_deg(occ_disc)

    out_deg = world_angle_deg(occ_out)
    if abs(out_deg - (-18.0)) > 1.0:
        ml2.isReversed = not ml2.isReversed
        j1.jointMotion.rotationValue = math.radians(180.0)
        adsk.doEvents()
        out_deg = world_angle_deg(occ_out)

    disc_t = occ_disc.transform2.translation
    hole0_local = adsk.core.Point3D.create(1.7, 0.0, 0.0)
    hole0_world = hole0_local.copy()
    hole0_world.transformBy(occ_disc.transform2)
    pin0_world = adsk.core.Point3D.create(1.7, 0.0, 0.0)
    pin0_world.transformBy(occ_out.transform2)
    pin_to_hole_mm = math.hypot(hole0_world.x - pin0_world.x, hole0_world.y - pin0_world.y) * 10.0

    # Full 360-degree 12-angle real 3D interference verification
    all_occs_coll = adsk.core.ObjectCollection.create()
    for o in (occ_housing, occ_cam, occ_disc, occ_out):
        all_occs_coll.add(o)
    interference_hits = []
    for test_deg in range(0, 360, 30):
        j1.jointMotion.rotationValue = math.radians(float(test_deg))
        adsk.doEvents()
        res = design.analyzeInterference(design.createInterferenceInput(all_occs_coll))
        for r in res:
            vol_mm3 = round(r.interferenceBody.volume * 1000.0, 3)
            if vol_mm3 > 0.001:
                interference_hits.append({'deg': test_deg, 'volMm3': vol_mm3})
    if interference_hits:
        raise RuntimeError(f'Demo interference detected: {interference_hits}')

    # Reset back to 0 deg cleanly, frame camera, and animate 2 full rotations (0..720 deg)
    j1.jointMotion.rotationValue = 0.0
    vp = app.activeViewport
    if vp:
        cam = vp.camera
        cam.isFitView = False
        cam.target = adsk.core.Point3D.create(0.0, 0.0, 0.9)
        cam.eye = adsk.core.Point3D.create(0.0, -7.2, 9.2)
        cam.upVector = adsk.core.Vector3D.create(0.0, 1.0, 0.0)
        vp.camera = cam
        vp.refresh()
    adsk.doEvents()

    for deg in range(0, 721, 10):
        j1.jointMotion.rotationValue = math.radians(float(deg))
        if vp:
            vp.refresh()
        adsk.doEvents()
        time.sleep(0.012)

    j1.jointMotion.rotationValue = 0.0
    if vp:
        vp.refresh()
    adsk.doEvents()

    # Select J1_Input_Cam in browser so user can right-click > 접합 관계 애니메이트 immediately
    try:
        app.userInterface.activeSelections.clear()
        app.userInterface.activeSelections.add(j1)
    except Exception:
        pass

    print(json.dumps({
        'docTitle': app.activeDocument.name,
        'designIntent': design.designIntent,
        'disc_center_cm': [round(disc_t.x, 4), round(disc_t.y, 4)],
        'disc_deg_at_180': round(disc_deg, 2),
        'out_deg_at_180': round(out_deg, 2),
        'ml1_reversed': ml1.isReversed,
        'ml2_reversed': ml2.isReversed,
        'pin_to_hole_offset_mm': round(pin_to_hole_mm, 3),
        'sweepAnglesTested': 12,
        'totalInterferenceCount': len(interference_hits)
    }, ensure_ascii=False))
`

async function mcpCall(method, params, sessionId, isNotification = false) {
  const headers = {
    'Content-Type': 'application/json',
    Accept: 'application/json, text/event-stream'
  }
  if (sessionId) headers['MCP-Session-Id'] = sessionId

  const payload = { jsonrpc: '2.0', method }
  if (!isNotification) payload.id = 1
  if (params !== undefined) payload.params = params

  const resp = await fetch(MCP_URL, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(45000)
  })
  const nextSid = resp.headers.get('mcp-session-id') || sessionId
  const text = (await resp.text()).trim()
  if (!text) return { data: null, sessionId: nextSid }
  if (text.startsWith('data:')) {
    const lines = text
      .split(/\r?\n/)
      .filter((l) => l.startsWith('data:'))
      .map((l) => l.slice(5).trim())
      .filter(Boolean)
    return { data: JSON.parse(lines[lines.length - 1] ?? '{}'), sessionId: nextSid }
  }
  return { data: JSON.parse(text), sessionId: nextSid }
}

async function main() {
  const initRes = await mcpCall('initialize', {
    protocolVersion: '2025-03-26',
    capabilities: {},
    clientInfo: { name: 'cycloidal-demo', version: '1.0.0' }
  })
  const sid = initRes.sessionId
  await mcpCall('notifications/initialized', undefined, sid, true)

  const execRes = await mcpCall(
    'tools/call',
    {
      name: 'fusion_mcp_execute',
      arguments: {
        featureType: 'script',
        object: { script: FUSION_DEMO_SCRIPT }
      }
    },
    sid
  )

  const rawText = execRes.data?.result?.content?.[0]?.text ?? ''
  if (!rawText) {
    console.log(JSON.stringify(execRes.data, null, 2))
    process.exit(1)
  }

  let parsed = rawText
  try {
    parsed = JSON.parse(rawText)
  } catch {
    // keep string
  }

  if (parsed && typeof parsed === 'object' && parsed.success === false) {
    console.error(JSON.stringify(parsed, null, 2))
    process.exit(1)
  }

  const msg = parsed && typeof parsed === 'object' ? parsed.message : ''
  if (msg) {
    try {
      console.log(JSON.stringify(JSON.parse(msg), null, 2))
      return
    } catch {
      console.log(msg)
      return
    }
  }
  console.log(JSON.stringify(parsed, null, 2))
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err))
  process.exit(1)
})
