import type {
  ActionFeedback,
  CadStep,
  CycloidCurveParams,
  PartRecipe,
  TelemetrySnapshot
} from '../../shared/types'
import { FusionMcpClient } from './fusionMcpClient'

export function validateCycloidParams(params: CycloidCurveParams): {
  ok: boolean
  error?: string
  undercutFactor: number
} {
  const lobes = Math.round(params.lobes)
  const pins = lobes + 1
  const { pitchRadiusMm: R, pinDiameterMm: Dr, eccentricityMm: E, clearanceMm, samplePoints } = params

  if (!Number.isFinite(lobes) || lobes < 4 || lobes > 30) {
    return { ok: false, error: '로브 수(감속비)는 4 ~ 30 사이여야 합니다.', undercutFactor: 0 }
  }
  if (!Number.isFinite(R) || R < 8 || R > 120) {
    return { ok: false, error: '피치 반지름(R)은 8 ~ 120 mm 사이여야 합니다.', undercutFactor: 0 }
  }
  if (!Number.isFinite(Dr) || Dr < 1 || Dr > 25) {
    return { ok: false, error: '링 핀 직경(Dr)은 1 ~ 25 mm 사이여야 합니다.', undercutFactor: 0 }
  }
  if (!Number.isFinite(E) || E < 0.2 || E > 10) {
    return { ok: false, error: '편심량(E)은 0.2 ~ 10 mm 사이여야 합니다.', undercutFactor: 0 }
  }
  if (!Number.isFinite(clearanceMm) || clearanceMm < 0 || clearanceMm > 1.5) {
    return { ok: false, error: '프린팅 공차는 0 ~ 1.5 mm 사이여야 합니다.', undercutFactor: 0 }
  }
  if (!Number.isFinite(samplePoints) || samplePoints < 40 || samplePoints > 300) {
    return { ok: false, error: '샘플 포인트 수는 40 ~ 300 사이여야 합니다.', undercutFactor: 0 }
  }

  const undercutFactor = R / (E * pins)
  if (undercutFactor <= 1.02) {
    return {
      ok: false,
      error: '언더컷 발생 위험 (R / (E×N) <= 1.02). 피치 반지름(R)을 키우거나 편심량(E)을 줄여주세요.',
      undercutFactor
    }
  }

  if (params.includeHoles) {
    if (!Number.isFinite(params.centerHoleDiameterMm) || params.centerHoleDiameterMm < 4) {
      return { ok: false, error: '중앙 베어링 홀 직경은 4 mm 이상이어야 합니다.', undercutFactor }
    }
    if (!Number.isFinite(params.outputPinCount) || params.outputPinCount < 3 || params.outputPinCount > 12) {
      return { ok: false, error: '출력 핀 홀 개수는 3 ~ 12개 사이여야 합니다.', undercutFactor }
    }
  }

  return { ok: true, undercutFactor }
}

export function buildCycloidCurveScript(params: CycloidCurveParams): string {
  const lobes = Math.round(params.lobes)
  const pins = lobes + 1
  const R_cm = (params.pitchRadiusMm / 10.0).toFixed(5)
  const Rr_cm = ((params.pinDiameterMm / 2.0 + params.clearanceMm) / 10.0).toFixed(5)
  const E_cm = (params.eccentricityMm / 10.0).toFixed(5)
  const z_cm = (params.zOffsetMm / 10.0).toFixed(5)
  const shift_cm = params.applyEccentricShift ? E_cm : '0.0'
  const steps = Math.max(40, Math.min(300, Math.round(params.samplePoints)))
  const sketchName = `Cycloid_${lobes}T_R${Number(params.pitchRadiusMm.toFixed(1))}_E${Number(params.eccentricityMm.toFixed(2))}`

  const holeBlock = params.includeHoles
    ? `
    center_r = ${(params.centerHoleDiameterMm / 20.0).toFixed(5)}
    out_r_pcd = ${(params.outputPitchRadiusMm / 10.0).toFixed(5)}
    out_hole_r = ${((params.outputPinDiameterMm + 2.0 * params.eccentricityMm + 0.2) / 20.0).toFixed(5)}
    out_count = ${Math.round(params.outputPinCount)}
    sk.sketchCurves.sketchCircles.addByCenterRadius(adsk.core.Point3D.create(shift_x, 0.0, 0.0), center_r)
    for k in range(out_count):
        ang = 2.0 * math.pi * k / out_count
        sk.sketchCurves.sketchCircles.addByCenterRadius(
            adsk.core.Point3D.create(shift_x + out_r_pcd * math.cos(ang), out_r_pcd * math.sin(ang), 0.0),
            out_hole_r
        )`
    : ''

  return `import adsk.core, adsk.fusion, math

def run(_context: str):
    app = adsk.core.Application.get()
    design = adsk.fusion.Design.cast(app.activeProduct)
    root = design.rootComponent

    z_offset = ${z_cm}
    if abs(z_offset) > 0.0001:
        planes = root.constructionPlanes
        pi = planes.createInput()
        pi.setByOffset(root.xYConstructionPlane, adsk.core.ValueInput.createByReal(z_offset))
        target_plane = planes.add(pi)
    else:
        target_plane = root.xYConstructionPlane

    sk = root.sketches.add(target_plane)
    sk.name = ${JSON.stringify(sketchName)}

    R = ${R_cm}
    Rr = ${Rr_cm}
    E = ${E_cm}
    N = ${pins}
    shift_x = ${shift_cm}
    steps = ${steps}

    pts = adsk.core.ObjectCollection.create()
    for i in range(steps):
        t = 2.0 * math.pi * i / steps
        psi = math.atan2(math.sin((1 - N) * t), (R / (E * N)) - math.cos((1 - N) * t))
        x = R * math.cos(t) - Rr * math.cos(t + psi) - E * math.cos(N * t) + shift_x
        y = -R * math.sin(t) + Rr * math.sin(t + psi) + E * math.sin(N * t)
        pts.add(adsk.core.Point3D.create(x, y, 0.0))

    sp = sk.sketchCurves.sketchFittedSplines.add(pts)
    sp.isClosed = True
${holeBlock}
    if app.activeViewport:
        app.activeViewport.fit()
    print('cycloid_curve_created:' + sk.name)
`
}

const GHOST_OCCURRENCE_NAME = '__CADPILOT_GHOST__'

function buildRemoveGhostScript(): string {
  return `import adsk.core, adsk.fusion

def run(_context: str):
    app = adsk.core.Application.get()
    design = adsk.fusion.Design.cast(app.activeProduct)
    if not design:
        print('no_design')
        return
    root = design.rootComponent
    removed_cg = 0
    cgs = root.customGraphicsGroups
    for i in range(cgs.count - 1, -1, -1):
        cg = cgs.item(i)
        if cg.id == '${GHOST_OCCURRENCE_NAME}':
            cg.deleteMe()
            removed_cg += 1
    for i in range(root.occurrences.count - 1, -1, -1):
        try:
            occ = root.occurrences.item(i)
            if occ.component and occ.component.name.startswith('${GHOST_OCCURRENCE_NAME}'):
                occ.deleteMe()
        except Exception:
            pass
    if app.activeViewport:
        app.activeViewport.refresh()
    print(f'removed_cg:{removed_cg}')
`
}

function buildFallbackGhostScript(recipe: PartRecipe): string {
  const wCm = Math.max(0.5, recipe.targetDimensionsMm.width / 10.0)
  const dCm = Math.max(0.5, recipe.targetDimensionsMm.depth / 10.0)
  const hCm = Math.max(0.5, recipe.targetDimensionsMm.height / 10.0)

  return `import adsk.core, adsk.fusion

def run(_context: str):
    app = adsk.core.Application.get()
    design = adsk.fusion.Design.cast(app.activeProduct)
    root = design.rootComponent
    cgs = root.customGraphicsGroups
    for i in range(cgs.count - 1, -1, -1):
        cg = cgs.item(i)
        if cg.id == '${GHOST_OCCURRENCE_NAME}':
            cg.deleteMe()
    cg = cgs.add()
    cg.id = '${GHOST_OCCURRENCE_NAME}'
    tb = adsk.fusion.TemporaryBRepManager.get()
    box = tb.createBox(
        adsk.core.OrientedBoundingBox3D.create(
            adsk.core.Point3D.create(0, 0, ${(hCm / 2).toFixed(3)}),
            adsk.core.Vector3D.create(1, 0, 0),
            adsk.core.Vector3D.create(0, 1, 0),
            ${wCm.toFixed(3)},
            ${dCm.toFixed(3)},
            ${hCm.toFixed(3)}
        )
    )
    ent = cg.addBRepBody(box)
    c = adsk.core.Color.create(175, 186, 192, 72)
    ent.color = adsk.fusion.CustomGraphicsBasicMaterialColorEffect.create(c, c, c, c, 0.2, 0.25)
    ent.isSelectable = False
    if app.activeViewport:
        app.activeViewport.refresh()
    print('ghost_fallback_cg_ok')
`
}

export class FusionActions {
  private readonly mcp: FusionMcpClient

  constructor(mcp: FusionMcpClient) {
    this.mcp = mcp
  }

  private ensureDefaultCommand(snapshot: TelemetrySnapshot): ActionFeedback | null {
    if (!snapshot.connected) {
      return {
        ok: false,
        message: 'Fusion 360 MCP와 연결되어 있지 않습니다.',
        timestamp: Date.now()
      }
    }
    if (snapshot.activeCommand && !snapshot.activeCommand.isDefaultCommand) {
      return {
        ok: false,
        message: `'${snapshot.activeCommand.commandName}' 대화상자가 열려 있습니다. Esc 키로 닫은 뒤 다시 실행하세요.`,
        timestamp: Date.now()
      }
    }
    return null
  }

  public async toggleGhost(
    recipe: PartRecipe,
    enable: boolean,
    snapshot: TelemetrySnapshot
  ): Promise<{ active: boolean; feedback: ActionFeedback }> {
    const guard = this.ensureDefaultCommand(snapshot)
    if (guard) {
      return { active: !enable, feedback: guard }
    }

    if (!enable) {
      const res = await this.mcp.runWriteScript(buildRemoveGhostScript())
      return {
        active: !res.ok,
        feedback: {
          ok: res.ok,
          message: res.ok
            ? '반투명 목표 실루엣(Ghost)을 숨겼습니다.'
            : `Ghost 제거 실패: ${res.error ?? '알 수 없는 오류'}`,
          timestamp: Date.now()
        }
      }
    }

    const script = recipe.ghostScript?.trim() || buildFallbackGhostScript(recipe)
    const res = await this.mcp.runWriteScript(script)
    return {
      active: res.ok,
      feedback: {
        ok: res.ok,
        message: res.ok
          ? '반투명 목표 실루엣을 Fusion 360 뷰포트에 표시했습니다.'
          : `Ghost 생성 실패: ${res.error ?? '알 수 없는 오류'}`,
        timestamp: Date.now()
      }
    }
  }

  public async executeShowMe(step: CadStep, snapshot: TelemetrySnapshot): Promise<ActionFeedback> {
    const guard = this.ensureDefaultCommand(snapshot)
    if (guard) return guard

    if (!step.showMeScript?.trim()) {
      return {
        ok: false,
        message: '이 스텝에는 자동 시범 보기 스크립트가 정의되어 있지 않습니다.',
        timestamp: Date.now()
      }
    }

    const res = await this.mcp.runWriteScript(step.showMeScript, 35000)
    if (!res.ok) {
      return {
        ok: false,
        message: `시범 보기 실행 실패: ${res.error ?? '오류'}`,
        timestamp: Date.now()
      }
    }

    return {
      ok: true,
      message: `'${step.title}' 시범을 실행했습니다. 직접 연습하려면 [되돌리기 (Undo)]를 누르세요.`,
      timestamp: Date.now()
    }
  }

  public async undo(snapshot: TelemetrySnapshot): Promise<ActionFeedback> {
    const guard = this.ensureDefaultCommand(snapshot)
    if (guard) return guard

    const res = await this.mcp.undo()
    return {
      ok: res.ok,
      message: res.ok
        ? '방금 작업을 되돌렸습니다 (Undo). 이제 직접 해보세요!'
        : `되돌리기 실패: ${res.error ?? '되돌릴 작업이 없습니다.'}`,
      timestamp: Date.now()
    }
  }

  public async fitCamera(snapshot: TelemetrySnapshot): Promise<ActionFeedback> {
    const guard = this.ensureDefaultCommand(snapshot)
    if (guard) return guard

    const script = `import adsk.core
def run(_context: str):
    app = adsk.core.Application.get()
    vp = app.activeViewport
    if vp:
        vp.fit()
    print('fit_ok')
`
    const res = await this.mcp.runWriteScript(script)
    return {
      ok: res.ok,
      message: res.ok ? '뷰포트 화면을 모델에 맞췄습니다.' : `카메라 맞춤 실패: ${res.error ?? ''}`,
      timestamp: Date.now()
    }
  }

  public async generateCycloidCurve(
    params: CycloidCurveParams,
    snapshot: TelemetrySnapshot
  ): Promise<ActionFeedback> {
    const check = validateCycloidParams(params)
    if (!check.ok) {
      return {
        ok: false,
        message: check.error || '사이클로이드 치수 검증에 실패했습니다.',
        timestamp: Date.now()
      }
    }

    const guard = this.ensureDefaultCommand(snapshot)
    if (guard) return guard

    const script = buildCycloidCurveScript(params)
    const res = await this.mcp.runWriteScript(script, 15000)
    return {
      ok: res.ok,
      message: res.ok
        ? `${Math.round(params.lobes)}로브 사이클로이드 곡선(R=${params.pitchRadiusMm}mm, E=${params.eccentricityMm}mm)을 Fusion 360 스케치에 생성했습니다.`
        : `사이클로이드 곡선 생성 실패: ${res.error ?? '알 수 없는 오류'}`,
      timestamp: Date.now()
    }
  }
}
