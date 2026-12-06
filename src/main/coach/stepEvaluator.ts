import type {
  ActiveCommandInfo,
  BodyTelemetry,
  CadStep,
  PartRecipe,
  SketchProfileTelemetry,
  SketchTelemetry,
  StepEvalResult,
  SubCheckResult,
  TelemetrySnapshot,
  VerificationRule
} from '../../shared/types'

export interface StepBaseline {
  initialized: boolean
  sketchCount: number
  totalCurves: number
  totalProfiles: number
  totalCircles: number
  activeSketchName: string | null
  activeSketchCurves: number
  activeSketchProfiles: number
  bodyCount: number
  bodyVolumes: number[]
  timelineCount: number
  timelineSignatures: string[]
  wasInSketch: boolean
  enteredAt: number
}

export interface ReconcileResult {
  detectedStepIndex: number
  autoCompletedIds: string[]
  evalByStep: StepEvalResult[]
}

export function captureStepBaseline(snapshot: TelemetrySnapshot): StepBaseline {
  const totalCurves = snapshot.sketches.reduce((acc, s) => acc + s.curveCount, 0)
  const totalProfiles = snapshot.sketches.reduce((acc, s) => acc + s.profileCount, 0)
  const totalCircles = snapshot.sketches.reduce((acc, s) => acc + s.circleCount, 0)

  return {
    initialized: snapshot.connected,
    sketchCount: snapshot.sketches.length,
    totalCurves,
    totalProfiles,
    totalCircles,
    activeSketchName: snapshot.activeSketch?.name ?? null,
    activeSketchCurves: snapshot.activeSketch?.curveCount ?? 0,
    activeSketchProfiles: snapshot.activeSketch?.profileCount ?? 0,
    bodyCount: snapshot.bodies.length,
    bodyVolumes: snapshot.bodies.map((b) => b.volumeCm3),
    timelineCount: snapshot.timeline.length,
    timelineSignatures: snapshot.timeline.map((t) => `${t.entityType}|${t.name}`),
    wasInSketch: snapshot.isInSketch,
    enteredAt: Date.now()
  }
}

function parseNumericMmFromInput(rawVal: unknown, expr?: string): number | null {
  if (typeof expr === 'string') {
    const m = expr.match(/([-+]?\d+(?:\.\d+)?)\s*(mm|cm)?/i)
    if (m) {
      const n = Number(m[1])
      if (!Number.isNaN(n)) {
        return m[2]?.toLowerCase() === 'cm' ? n * 10 : n
      }
    }
  }
  if (typeof rawVal === 'number' && !Number.isNaN(rawVal)) {
    return Math.round(rawVal * 100) / 10
  }
  return null
}

function commandMatches(cmd: ActiveCommandInfo | null, expectedIds?: string[]): boolean {
  if (!cmd || cmd.isDefaultCommand || !expectedIds?.length) return false
  const cid = cmd.commandId.toLowerCase()
  const cname = cmd.commandName.toLowerCase()
  return expectedIds.some((e) => {
    const needle = e.toLowerCase()
    return cid.includes(needle) || cname.includes(needle)
  })
}

function isWrongInteractiveCommand(
  cmd: ActiveCommandInfo | null,
  expectedIds?: string[]
): boolean {
  if (!cmd || cmd.isDefaultCommand || !expectedIds?.length) return false
  const cid = cmd.commandId.toLowerCase()
  if (
    cid.includes('orbit') ||
    cid.includes('pan') ||
    cid.includes('zoom') ||
    cid.includes('lookat') ||
    cid.includes('select')
  ) {
    return false
  }
  return !commandMatches(cmd, expectedIds)
}

function evaluateExtrudeInputs(
  cmd: ActiveCommandInfo,
  expectedDistanceMm?: number,
  toleranceMm = 1.5,
  expectedOperation?: 'new_body' | 'join' | 'cut'
): {
  profileSelected: boolean
  distanceMm: number | null
  distanceOk: boolean
  operationValue: string | null
  operationMismatch: string | null
} {
  const inputs = cmd.inputs ?? []
  let profileSelected = false
  let distanceMm: number | null = null
  let operationValue: string | null = null

  for (const inp of inputs) {
    const n = inp.name.toLowerCase()
    if (
      inp.type === 'selection' &&
      (n.includes('profile') || n.includes('프로파일') || n.includes('edge') || n.includes('모서리'))
    ) {
      if ((inp.selectionCount ?? 0) > 0) profileSelected = true
    }
    if (
      (inp.type === 'value' || inp.type === 'string') &&
      (n.includes('distance') ||
        n.includes('거리') ||
        n.includes('radius') ||
        n.includes('반지름') ||
        n.includes('thickness') ||
        n.includes('두께'))
    ) {
      const parsed = parseNumericMmFromInput(inp.value, inp.expression)
      if (parsed !== null && distanceMm === null) {
        distanceMm = parsed
      }
    }
    if (inp.type === 'dropdown' && (n.includes('operation') || n.includes('작업') || n.includes('생성'))) {
      operationValue = String(inp.value ?? '')
    }
  }

  const distanceOk =
    expectedDistanceMm === undefined
      ? distanceMm !== null && Math.abs(distanceMm) > 0.05
      : distanceMm !== null && Math.abs(Math.abs(distanceMm) - Math.abs(expectedDistanceMm)) <= toleranceMm

  let operationMismatch: string | null = null
  if (expectedOperation && operationValue) {
    const v = operationValue.toLowerCase()
    if (expectedOperation === 'cut' && !v.includes('cut') && !v.includes('잘라')) {
      operationMismatch = `현재 작업이 '${operationValue}'입니다. '잘라내기(Cut)'로 변경하세요.`
    } else if (expectedOperation === 'new_body' && !v.includes('new') && !v.includes('새')) {
      operationMismatch = `현재 작업이 '${operationValue}'입니다. '새 본체(New Body)'인지 확인하세요.`
    }
  }

  return { profileSelected, distanceMm, distanceOk, operationValue, operationMismatch }
}

export function recipeNeedsAssembly(recipe: PartRecipe): boolean {
  return recipe.steps.some((step) => {
    const r = step.verify
    if (r.kind === 'timeline_feature') {
      const f = r.featureTypeIncludes.toLowerCase()
      return f.includes('occurrence') || f.includes('joint') || f.includes('motionlink')
    }
    if (r.kind === 'active_command') {
      return r.commandIds.some((id) => id.toLowerCase().includes('animatemodel'))
    }
    return false
  })
}

function isCircularPatternCommand(cmd: ActiveCommandInfo | null): boolean {
  if (!cmd || cmd.isDefaultCommand) return false
  const cid = cmd.commandId.toLowerCase()
  const cname = cmd.commandName.toLowerCase()
  return (
    cid.includes('circularpattern') ||
    cid.includes('patterncircular') ||
    cname.includes('원형 패턴') ||
    cname.includes('circular pattern')
  )
}

function evaluateCircularPatternInputs(cmd: ActiveCommandInfo): string | null {
  const inputs = cmd.inputs ?? []
  for (const inp of inputs) {
    const n = inp.name.toLowerCase()
    if (inp.type === 'dropdown' && (n.includes('type') || n.includes('유형') || n.includes('객체'))) {
      const val = String(inp.value ?? '').toLowerCase()
      if (val.includes('bod') || val.includes('본체')) {
        return "주의! 원형 패턴 [객체 유형]이 '본체'로 되어 있으면 하우징 전체가 중복 복제됩니다. '피처(Features)'로 바꾸고 타임라인의 핀 돌출을 선택하세요!"
      }
    }
  }
  return null
}

function buildChecksFromDefs(
  step: CadStep,
  states: Array<{ done: boolean; currentValue?: string }>
): SubCheckResult[] {
  return step.checklist.map((item, idx) => ({
    id: item.id,
    label: item.label,
    done: states[idx]?.done ?? false,
    currentValue: states[idx]?.currentValue
  }))
}

function profileDimensions2D(prof: SketchProfileTelemetry): [number, number] {
  const dims = [prof.sizeMm[0], prof.sizeMm[1], prof.sizeMm[2]]
    .filter((v) => v > 0.1)
    .sort((a, b) => b - a)
  const w = dims[0] ?? 0
  const h = dims[1] ?? dims[0] ?? 0
  return [w, h]
}

function profileMatches2D(
  prof: SketchProfileTelemetry,
  approxWidthMm: number | undefined,
  approxHeightMm: number | undefined,
  tol: number
): boolean {
  const [w, h] = profileDimensions2D(prof)
  const targets = [approxWidthMm, approxHeightMm]
    .filter((v): v is number => typeof v === 'number')
    .sort((a, b) => b - a)
  if (targets.length === 2) {
    return Math.abs(w - targets[0]) <= tol && Math.abs(h - targets[1]) <= tol
  }
  if (targets.length === 1) {
    return Math.abs(w - targets[0]) <= tol || Math.abs(h - targets[0]) <= tol
  }
  return true
}

function sketchMatchesRule(
  sk: SketchTelemetry,
  rule: Extract<VerificationRule, { kind: 'sketch_profile' }>,
  snapshot: TelemetrySnapshot
): {
  matched: boolean
  curvesOk: boolean
  circlesOk: boolean
  splinesOk: boolean
  profilesOk: boolean
  dimOk: boolean
  finishedOk: boolean
  dimSummary: string
} {
  const tol = rule.toleranceMm ?? 3.0
  const curvesOk = sk.curveCount >= (rule.minCurves ?? 1)
  const circlesOk = rule.minCircles ? sk.circleCount >= rule.minCircles : true
  const splinesOk =
    rule.minSplines !== undefined && sk.splineCount !== undefined
      ? sk.splineCount >= rule.minSplines
      : true
  const profilesOk = sk.profileCount >= rule.minProfiles
  const finishedOk = rule.requireFinished
    ? !snapshot.isInSketch || snapshot.activeSketch?.name !== sk.name
    : true

  let dimOk = profilesOk
  let dimSummary = ''

  if (sk.profiles.length > 0) {
    if (rule.approxWidthMm !== undefined || rule.approxHeightMm !== undefined) {
      const hit = sk.profiles.find((p) =>
        profileMatches2D(p, rule.approxWidthMm, rule.approxHeightMm, tol)
      )
      const chosen =
        hit ??
        sk.profiles.reduce((a, b) =>
          a.sizeMm[0] * a.sizeMm[1] >= b.sizeMm[0] * b.sizeMm[1] ? a : b
        )
      const [w, h] = profileDimensions2D(chosen)
      dimSummary = `${w.toFixed(1)} × ${h.toFixed(1)} mm`
      dimOk = Boolean(hit)
    } else {
      const best = sk.profiles.reduce((a, b) =>
        a.sizeMm[0] * a.sizeMm[1] >= b.sizeMm[0] * b.sizeMm[1] ? a : b
      )
      const [w, h] = profileDimensions2D(best)
      dimSummary = `${w.toFixed(1)} × ${h.toFixed(1)} mm`
    }
  } else {
    dimOk = false
  }

  return {
    matched: curvesOk && circlesOk && splinesOk && profilesOk && dimOk && finishedOk,
    curvesOk,
    circlesOk,
    splinesOk,
    profilesOk,
    dimOk,
    finishedOk,
    dimSummary
  }
}

function findMatchingSketch(
  snapshot: TelemetrySnapshot,
  rule: Extract<VerificationRule, { kind: 'sketch_profile' }>
): SketchTelemetry | null {
  for (let i = snapshot.sketches.length - 1; i >= 0; i--) {
    const sk = snapshot.sketches[i]
    if (sketchMatchesRule(sk, rule, snapshot).matched) {
      return sk
    }
  }
  return null
}

function bodyMatchesApproxSize(
  body: BodyTelemetry,
  approxSizeMm: [number, number, number],
  tol: number
): boolean {
  const sortedActual = [...body.sizeMm].sort((a, b) => b - a)
  const sortedTarget = [...approxSizeMm].sort((a, b) => b - a)
  return sortedActual.every((v, idx) => Math.abs(v - sortedTarget[idx]) <= tol)
}

function bodyMatchesFootprint(
  body: BodyTelemetry,
  footprintMm: [number, number],
  tol: number,
  minHeightMm?: number,
  maxHeightMm?: number
): boolean {
  const targetFp = [...footprintMm].sort((a, b) => b - a)
  const pairs: Array<[number, number, number]> = [
    [0, 1, 2],
    [0, 2, 1],
    [1, 2, 0]
  ]
  for (const [i, j, k] of pairs) {
    const fp = [body.sizeMm[i], body.sizeMm[j]].sort((a, b) => b - a)
    const h = body.sizeMm[k]
    const fpOk = Math.abs(fp[0] - targetFp[0]) <= tol && Math.abs(fp[1] - targetFp[1]) <= tol
    const minOk = minHeightMm === undefined || h >= minHeightMm - tol
    const maxOk = maxHeightMm === undefined || h <= maxHeightMm + tol
    if (fpOk && minOk && maxOk) {
      return true
    }
  }
  return false
}

function bodyMatchesCenter(
  body: BodyTelemetry,
  approxCenterMm: [number, number, number],
  tol: number
): boolean {
  if (!body.centerMm) return true
  return (
    Math.abs(body.centerMm[0] - approxCenterMm[0]) <= tol &&
    Math.abs(body.centerMm[1] - approxCenterMm[1]) <= tol &&
    Math.abs(body.centerMm[2] - approxCenterMm[2]) <= tol
  )
}

function bodyMatchesRule(
  body: BodyTelemetry,
  rule: Extract<VerificationRule, { kind: 'body_count' }>
): { sizeOk: boolean; facesOk: boolean; centerOk: boolean; volumeOk: boolean; matched: boolean } {
  const tol = rule.toleranceMm ?? 4.0
  const facesOk = rule.minFaces === undefined || body.faceCount >= rule.minFaces

  let sizeOk = true
  if (rule.approxSizeMm) {
    sizeOk = bodyMatchesApproxSize(body, rule.approxSizeMm, tol)
  } else if (rule.footprintMm) {
    sizeOk = bodyMatchesFootprint(body, rule.footprintMm, tol, rule.minHeightMm, rule.maxHeightMm)
  } else {
    const maxDim = Math.max(...body.sizeMm)
    if (rule.minHeightMm !== undefined && maxDim < rule.minHeightMm - tol) sizeOk = false
    if (rule.maxHeightMm !== undefined && maxDim > rule.maxHeightMm + tol) sizeOk = false
  }

  const centerOk = rule.approxCenterMm
    ? bodyMatchesCenter(body, rule.approxCenterMm, rule.centerToleranceMm ?? 0.6)
    : true
  const volumeOk = rule.maxVolumeCm3 !== undefined ? body.volumeCm3 <= rule.maxVolumeCm3 : true

  return { sizeOk, facesOk, centerOk, volumeOk, matched: sizeOk && facesOk && centerOk && volumeOk }
}

function findMatchingBody(
  bodies: BodyTelemetry[],
  rule: Extract<VerificationRule, { kind: 'body_count' }>
): { exact: BodyTelemetry | null; sizeOnly: BodyTelemetry | null } {
  let sizeOnly: BodyTelemetry | null = null
  for (let i = bodies.length - 1; i >= 0; i--) {
    const b = bodies[i]
    const res = bodyMatchesRule(b, rule)
    if (res.matched) return { exact: b, sizeOnly: b }
    if (res.sizeOk && !sizeOnly) sizeOnly = b
  }
  return { exact: null, sizeOnly }
}

function isStrongMilestone(step: CadStep): boolean {
  const r = step.verify
  if (r.kind === 'body_count' && Boolean(r.approxSizeMm || r.footprintMm)) return true
  if (r.kind === 'timeline_feature') return true
  if (
    r.kind === 'sketch_profile' &&
    Boolean(r.approxWidthMm !== undefined || r.approxHeightMm !== undefined || r.minSplines !== undefined)
  ) {
    return true
  }
  return false
}

function isStepSignatureMet(
  step: CadStep,
  snapshot: TelemetrySnapshot,
  baseline: StepBaseline
): boolean {
  if (!snapshot.connected) return false
  const rule = step.verify
  const cmd = snapshot.activeCommand

  switch (rule.kind) {
    case 'in_sketch':
      return snapshot.isInSketch || snapshot.sketches.length >= (rule.minSketchesAfter ?? 1)

    case 'sketch_profile':
      return Boolean(findMatchingSketch(snapshot, rule))

    case 'sketch_finished':
      return (
        !snapshot.isInSketch &&
        snapshot.sketches.length >= rule.minSketches &&
        snapshot.sketches.some((s) => s.curveCount > 0 && s.profileCount > 0)
      )

    case 'active_command': {
      if (!commandMatches(cmd, rule.commandIds)) return false
      if (rule.expectedDistanceMm !== undefined && cmd) {
        const ext = evaluateExtrudeInputs(
          cmd,
          rule.expectedDistanceMm,
          rule.toleranceMm,
          rule.expectedOperation
        )
        return ext.profileSelected && ext.distanceOk && !ext.operationMismatch
      }
      return true
    }

    case 'body_count': {
      const inExtrude = commandMatches(cmd, ['Extrude'])
      if (inExtrude) return false
      if (snapshot.bodies.length < rule.minBodies) return false
      return Boolean(findMatchingBody(snapshot.bodies, rule).exact)
    }

    case 'body_volume_decreased': {
      if (!baseline.initialized) return false
      const idx = rule.baselineBodyIndex ?? 0
      const baseVol = baseline.bodyVolumes[idx] ?? 0
      const currVol = snapshot.bodies[idx]?.volumeCm3 ?? 0
      const inCmd = commandMatches(cmd, rule.expectedCommandIds ?? ['Extrude', 'Hole'])
      return !inCmd && baseVol > 0 && currVol > 0 && currVol < baseVol - 0.05
    }

    case 'timeline_feature': {
      const needle = rule.featureTypeIncludes.toLowerCase()
      const matching = snapshot.timeline.filter(
        (t) => t.entityType.toLowerCase().includes(needle) || t.name.toLowerCase().includes(needle)
      )
      const inCmd = commandMatches(cmd, rule.expectedCommandIds)
      return !inCmd && matching.length >= rule.minCount && matching.every((t) => t.healthy)
    }

    case 'manual_or_timeline': {
      const matching = snapshot.timeline.filter((t) => {
        const hay = `${t.entityType} ${t.name}`.toLowerCase()
        return rule.featureKeywords.some((kw) => hay.includes(kw.toLowerCase()))
      })
      const inCmd = commandMatches(cmd, rule.expectedCommandIds)
      return (
        !inCmd &&
        snapshot.timeline.length >= rule.minTimelineCount &&
        (rule.featureKeywords.length === 0 || matching.length > 0) &&
        snapshot.timeline.every((t) => t.healthy)
      )
    }
  }
}

export function reconcileCurriculumState(
  recipe: PartRecipe,
  snapshot: TelemetrySnapshot,
  manualCompletedIds: Set<string>,
  currentBaseline: StepBaseline
): ReconcileResult {
  const steps = recipe.steps
  if (steps.length === 0) {
    return { detectedStepIndex: 0, autoCompletedIds: [], evalByStep: [] }
  }

  if (!snapshot.connected) {
    const evalByStep = steps.map((s) => evaluateStep(s, snapshot, currentBaseline, manualCompletedIds))
    return {
      detectedStepIndex: 0,
      autoCompletedIds: Array.from(manualCompletedIds),
      evalByStep
    }
  }

  const rawMet = steps.map((s) => isStepSignatureMet(s, snapshot, currentBaseline))

  let lastStrongMilestoneIdx = -1
  for (let i = 0; i < steps.length; i++) {
    if (isStrongMilestone(steps[i]) && rawMet[i]) {
      lastStrongMilestoneIdx = i
    }
  }

  const inferredDone = steps.map((s, idx) => {
    if (manualCompletedIds.has(s.id)) return true
    if (rawMet[idx]) return true
    if (idx <= lastStrongMilestoneIdx) return true
    return false
  })

  // Ensure sketch_finished isn't marked done if a prior sketch_profile step is still unfinished
  for (let i = 1; i < steps.length; i++) {
    if (steps[i].verify.kind === 'sketch_finished' && !inferredDone[i - 1]) {
      inferredDone[i] = false
    }
  }

  let detectedStepIndex = steps.length - 1
  for (let i = 0; i < steps.length; i++) {
    if (!inferredDone[i]) {
      detectedStepIndex = i
      break
    }
  }

  const autoCompletedIds = steps
    .filter((_, idx) => inferredDone[idx])
    .map((s) => s.id)

  const combinedSet = new Set([...manualCompletedIds, ...autoCompletedIds])
  const requiresAssembly = recipeNeedsAssembly(recipe)
  const evalByStep = steps.map((s) =>
    evaluateStep(s, snapshot, currentBaseline, combinedSet, requiresAssembly)
  )

  return {
    detectedStepIndex,
    autoCompletedIds,
    evalByStep
  }
}

export function evaluateStep(
  step: CadStep,
  snapshot: TelemetrySnapshot,
  baseline: StepBaseline,
  completedIds: Set<string>,
  requiresAssembly = false
): StepEvalResult {
  if (!snapshot.connected) {
    return {
      status: 'pending',
      progressPct: 0,
      headline: 'Fusion 360 MCP 연결을 기다리는 중...',
      warningMessage: snapshot.error || 'Fusion 360이 실행 중인지 확인하세요 (127.0.0.1:27182).',
      subChecks: step.checklist.map((c) => ({ id: c.id, label: c.label, done: false }))
    }
  }

  const rule: VerificationRule = step.verify
  const cmd = snapshot.activeCommand
  const res = evaluateRule(step, rule, snapshot, baseline, cmd)

  if (completedIds.has(step.id) && res.status !== 'completed') {
    return {
      status: 'completed',
      progressPct: 100,
      headline: '완료 확인된 단계입니다.',
      subChecks: step.checklist.map((c) => ({ id: c.id, label: c.label, done: true }))
    }
  }

  if (
    requiresAssembly &&
    snapshot.designIntent === 'part' &&
    res.status !== 'completed' &&
    !res.warningMessage
  ) {
    return {
      ...res,
      status: 'warning',
      warningMessage:
        "현재 문서가 '부품 디자인' 모드라 나중에 접합/작동 기능이 잠깁니다! [+ 새 탭 화살표 > 새로운 하이브리드 디자인]에서 시작하세요."
    }
  }

  if (
    snapshot.telemetryMode === 'degraded' &&
    snapshot.geometryWarning &&
    res.status !== 'completed' &&
    !res.warningMessage
  ) {
    return {
      ...res,
      warningMessage: snapshot.geometryWarning
    }
  }
  return res
}

function evaluateRule(
  step: CadStep,
  rule: VerificationRule,
  snapshot: TelemetrySnapshot,
  baseline: StepBaseline,
  cmd: ActiveCommandInfo | null
): StepEvalResult {
  switch (rule.kind) {
    case 'in_sketch': {
      const done = snapshot.isInSketch || snapshot.sketches.length >= (rule.minSketchesAfter ?? 1)
      const cmdActive = commandMatches(cmd, rule.expectedCommandIds ?? ['SketchCreate'])
      const checks = buildChecksFromDefs(step, [
        { done: cmdActive || done },
        {
          done,
          currentValue: snapshot.isInSketch
            ? snapshot.activeSketch?.name || '스케치 활성'
            : done
              ? `스케치 ${snapshot.sketches.length}개`
              : '대기 중'
        }
      ])
      const wrong =
        !done &&
        isWrongInteractiveCommand(cmd, rule.expectedCommandIds ?? ['SketchCreate', 'Sketch'])
      return {
        status: done ? 'completed' : wrong ? 'warning' : 'in_progress',
        progressPct: done ? 100 : checks[0]?.done ? 50 : 10,
        headline: done ? '스케치 모드 진입 확인!' : '평면을 클릭해 스케치를 시작하세요.',
        warningMessage: wrong
          ? `현재 '${cmd?.commandName}' 명령이 열려 있습니다. Esc로 닫고 [스케치 작성]을 눌러주세요.`
          : undefined,
        subChecks: checks
      }
    }

    case 'sketch_profile': {
      const matchedSketch = findMatchingSketch(snapshot, rule)
      const inspectSketch =
        matchedSketch ??
        snapshot.activeSketch ??
        snapshot.sketches[snapshot.sketches.length - 1] ??
        null

      if (!inspectSketch) {
        return {
          status: 'in_progress',
          progressPct: 10,
          headline: '안내된 스케치 도형을 그려주세요.',
          subChecks: buildChecksFromDefs(step, [
            { done: false, currentValue: '스케치 없음' },
            { done: false, currentValue: '닫힌 영역 0개' },
            { done: false, currentValue: '치수 대기' }
          ])
        }
      }

      const evalInfo = sketchMatchesRule(inspectSketch, rule, snapshot)
      const done = evalInfo.matched
      const checks = buildChecksFromDefs(step, [
        {
          done: evalInfo.curvesOk && evalInfo.circlesOk && evalInfo.splinesOk,
          currentValue: rule.minCircles
            ? `원 ${inspectSketch.circleCount}/${rule.minCircles}`
            : rule.minSplines
              ? `스플라인 ${inspectSketch.splineCount ?? inspectSketch.curveCount}`
              : `선/도형 ${inspectSketch.curveCount}개`
        },
        {
          done: evalInfo.profilesOk && evalInfo.finishedOk,
          currentValue:
            rule.requireFinished && !evalInfo.finishedOk
              ? '스케치 마무리 필요'
              : `닫힌 영역 ${inspectSketch.profileCount}개`
        },
        {
          done: evalInfo.dimOk && evalInfo.profilesOk,
          currentValue: evalInfo.dimSummary || (evalInfo.profilesOk ? '측정 완료' : '치수 대기')
        }
      ])

      const pct = Math.round((checks.filter((c) => c.done).length / Math.max(1, checks.length)) * 100)
      const warnDim = evalInfo.profilesOk && !evalInfo.dimOk && !matchedSketch

      return {
        status: done ? 'completed' : warnDim ? 'warning' : 'in_progress',
        progressPct: done ? 100 : pct,
        headline: done
          ? '스케치 도형과 치수가 완성되었습니다!'
          : rule.requireFinished && evalInfo.profilesOk && evalInfo.dimOk && !evalInfo.finishedOk
            ? '스케치 곡선이 완성되었습니다. [스케치 마무리]를 누르세요!'
            : warnDim
              ? `현재 크기 ${evalInfo.dimSummary} — 목표 치수에 맞게 그려주세요.`
              : '안내된 스케치 도형을 완성하세요.',
        warningMessage: warnDim
          ? `목표 치수 프로파일(${rule.approxWidthMm ?? '?'} × ${rule.approxHeightMm ?? '?'} mm)이 아직 감지되지 않았습니다.`
          : undefined,
        subChecks: checks
      }
    }

    case 'sketch_finished': {
      const hasSketch =
        snapshot.sketches.length >= rule.minSketches &&
        snapshot.sketches.some((s) => s.curveCount > 0 && s.profileCount > 0)
      const finished = hasSketch && !snapshot.isInSketch
      const checks = buildChecksFromDefs(step, [
        { done: hasSketch, currentValue: `스케치 ${snapshot.sketches.length}개` },
        { done: finished, currentValue: snapshot.isInSketch ? '아직 스케치 편집 중' : '3D 모드 복귀 완료' }
      ])
      return {
        status: finished ? 'completed' : 'in_progress',
        progressPct: finished ? 100 : hasSketch ? 55 : 10,
        headline: finished ? '스케치 마무리 완료! 3D 뷰로 돌아왔습니다.' : '우측 상단 [스케치 마무리] 버튼을 누르세요.',
        subChecks: checks
      }
    }

    case 'active_command': {
      const matched = commandMatches(cmd, rule.commandIds)
      const wrong = isWrongInteractiveCommand(cmd, rule.commandIds)
      let done = matched
      let warningMsg: string | undefined
      let detail = matched ? `${cmd?.commandName} 실행 중` : '대기 중'

      if (matched && cmd) {
        const ext = evaluateExtrudeInputs(
          cmd,
          rule.expectedDistanceMm,
          rule.toleranceMm,
          rule.expectedOperation
        )
        if (rule.expectedDistanceMm !== undefined) {
          done = ext.profileSelected && ext.distanceOk && !ext.operationMismatch
        }
        if (ext.operationMismatch) warningMsg = ext.operationMismatch
        if (ext.distanceMm !== null) {
          detail = `${ext.distanceMm.toFixed(1)} mm`
        }
      } else if (wrong) {
        warningMsg = `현재 '${cmd?.commandName}' 명령이 열려 있습니다. Esc로 닫고 안내된 명령을 열어주세요.`
      }

      const checks = buildChecksFromDefs(step, [
        { done: matched, currentValue: cmd?.commandName || '없음' },
        { done, currentValue: detail }
      ])
      return {
        status: done ? 'completed' : warningMsg ? 'warning' : 'in_progress',
        progressPct: done ? 100 : matched ? 50 : 10,
        headline: done ? '명령 설정이 준비되었습니다!' : '안내된 CAD 명령을 실행하고 값을 입력하세요.',
        warningMessage: warningMsg,
        subChecks: checks
      }
    }

    case 'body_count': {
      const bodiesCount = snapshot.bodies.length
      const hasBodies = bodiesCount >= rule.minBodies
      const { exact, sizeOnly } = findMatchingBody(snapshot.bodies, rule)
      const candidateBody = exact ?? sizeOnly ?? snapshot.bodies[bodiesCount - 1]
      const tol = rule.toleranceMm ?? 4.0

      const inExtrude = commandMatches(cmd, ['Extrude'])
      const inPattern = rule.minBodies === 1 && isCircularPatternCommand(cmd)
      const wrong = !inPattern && isWrongInteractiveCommand(cmd, ['Extrude', 'Sketch'])
      let liveMsg: string | undefined
      const extrudeDetail = inExtrude ? '돌출 창 입력 중' : inPattern ? '원형 패턴 입력 중' : '명령 대기'

      if (inExtrude && cmd) {
        const expectedOp = bodiesCount < rule.minBodies ? 'new_body' : undefined
        const ext = evaluateExtrudeInputs(cmd, undefined, tol, expectedOp)
        if (ext.operationMismatch) {
          liveMsg =
            bodiesCount < rule.minBodies
              ? "현재 작업이 '접합(Join)'입니다! 기존 부품에 붙지 않도록 반드시 '새 본체(New Body)'로 변경하세요."
              : ext.operationMismatch
        }
      } else if (inPattern && cmd) {
        const patWarn = evaluateCircularPatternInputs(cmd)
        if (patWarn) liveMsg = patWarn
      } else if (wrong) {
        liveMsg = `현재 '${cmd?.commandName}' 명령이 열려 있습니다. Esc로 닫고 돌출(E)을 눌러주세요.`
      }

      const sizeOk = Boolean(exact || sizeOnly)
      const sizeText = candidateBody
        ? `${candidateBody.sizeMm[0].toFixed(1)} × ${candidateBody.sizeMm[1].toFixed(1)} × ${candidateBody.sizeMm[2].toFixed(1)} mm`
        : '바디 없음'
      const tooManyBodies = rule.maxBodies !== undefined && bodiesCount > rule.maxBodies
      const done = hasBodies && !tooManyBodies && Boolean(exact) && !inExtrude

      let extraWarn: string | undefined
      if (tooManyBodies) {
        extraWarn = `본체가 ${bodiesCount}개로 분리되었습니다(목표 ${rule.maxBodies}개). 양면 돌출 두 칸 모두 양수(+)로 [접합]하거나 [수정 > 결합]으로 합쳐주세요.`
      } else if (!done && hasBodies && sizeOnly && !exact) {
        const checkDetail = bodyMatchesRule(sizeOnly, rule)
        if (!checkDetail.volumeOk && rule.maxVolumeCm3 !== undefined) {
          extraWarn = `본체 체적(${sizeOnly.volumeCm3.toFixed(2)} cm³)이 목표(${rule.maxVolumeCm3.toFixed(2)} cm³)보다 큽니다! 내부 축 구멍(관통 홀)이 막히지 않았는지 확인하세요.`
        } else if (!checkDetail.centerOk && rule.approxCenterMm && sizeOnly.centerMm) {
          const tStr = rule.approxCenterMm.map((n) => n.toFixed(2)).join(', ')
          const aStr = sizeOnly.centerMm.map((n) => n.toFixed(2)).join(', ')
          extraWarn = `본체 중심 위치가 목표(${tStr} mm)와 다릅니다(현재 ${aStr} mm). Z축 180° 회전이나 편심 좌표를 다시 확인하세요!`
        } else if (!checkDetail.facesOk && rule.minFaces !== undefined) {
          extraWarn = `본체 크기는 맞지만 구멍/세부 면이 부족합니다 (현재 ${sizeOnly.faceCount}면 / 필요 ${rule.minFaces}면 이상).`
        }
      }

      const checks = buildChecksFromDefs(step, [
        { done: inExtrude || Boolean(exact), currentValue: exact ? '생성됨' : extrudeDetail },
        { done: hasBodies && !tooManyBodies && sizeOk, currentValue: `바디 ${bodiesCount}개` },
        { done, currentValue: exact ? sizeText : sizeOnly ? `${sizeOnly.faceCount}면` : '목표 형상 대기' }
      ])

      return {
        status: done ? 'completed' : liveMsg || extraWarn ? 'warning' : 'in_progress',
        progressPct: done ? 100 : inExtrude ? 50 : sizeOnly ? 75 : 15,
        headline: done
          ? `3D 솔리드 바디 생성 완료! (${sizeText})`
          : extraWarn
            ? extraWarn
            : inExtrude
              ? '돌출 거리와 [새 본체] 옵션을 확인한 뒤 확인(Enter)을 누르세요.'
              : '안내된 치수로 3D 솔리드 본체를 만드세요.',
        warningMessage: liveMsg || extraWarn,
        subChecks: checks
      }
    }

    case 'body_volume_decreased': {
      const idx = rule.baselineBodyIndex ?? 0
      const baseVol = baseline.bodyVolumes[idx] ?? 0
      const currVol = snapshot.bodies[idx]?.volumeCm3 ?? 0
      const decreased = baseVol > 0 && currVol > 0 && currVol < baseVol - 0.05
      const inCmd = commandMatches(cmd, rule.expectedCommandIds ?? ['Extrude', 'Hole'])
      const wrong = isWrongInteractiveCommand(cmd, rule.expectedCommandIds ?? ['Extrude', 'Hole'])

      let warningMsg: string | undefined
      if (inCmd && cmd) {
        const ext = evaluateExtrudeInputs(cmd, undefined, 2, 'cut')
        if (ext.operationMismatch) warningMsg = ext.operationMismatch
      } else if (wrong) {
        warningMsg = `현재 '${cmd?.commandName}' 명령이 열려 있습니다. Esc로 닫고 돌출(E) > 잘라내기(Cut)를 사용하세요.`
      }

      const done = decreased && !inCmd
      const checks = buildChecksFromDefs(step, [
        { done: inCmd || decreased, currentValue: inCmd ? '잘라내기 설정 중' : decreased ? '적용됨' : '대기' },
        { done: decreased, currentValue: baseVol > 0 ? `${baseVol.toFixed(1)} → ${currVol.toFixed(1)} cm³` : '-' }
      ])
      return {
        status: done ? 'completed' : warningMsg ? 'warning' : 'in_progress',
        progressPct: done ? 100 : inCmd ? 50 : 10,
        headline: done
          ? '잘라내기(Cut) 피처가 성공적으로 반영되었습니다!'
          : '프로파일을 선택하고 작업(Operation)을 [잘라내기(Cut)]로 설정하세요.',
        warningMessage: warningMsg,
        subChecks: checks
      }
    }

    case 'timeline_feature': {
      const needle = rule.featureTypeIncludes.toLowerCase()
      const matching = snapshot.timeline.filter(
        (t) => t.entityType.toLowerCase().includes(needle) || t.name.toLowerCase().includes(needle)
      )
      const countOk = matching.length >= rule.minCount
      const healthy = matching.length > 0 && matching.every((t) => t.healthy)
      const inCmd = commandMatches(cmd, rule.expectedCommandIds)
      const wrong = isWrongInteractiveCommand(cmd, rule.expectedCommandIds)

      let prereqWarn: string | undefined
      if (needle.includes('motionlink') && !countOk) {
        const jointCount = snapshot.timeline.filter(
          (t) => t.entityType.toLowerCase().includes('joint') || t.name.toLowerCase().includes('회전')
        ).length
        if (jointCount === 0) {
          prereqWarn = '동작 링크를 연결할 회전 접합(Joint)이 아직 없습니다. 이전 단계(회전 접합 생성)를 먼저 완료하세요.'
        }
      }

      const done = countOk && healthy && !inCmd
      const checks = buildChecksFromDefs(step, [
        { done: inCmd || countOk, currentValue: inCmd ? `${cmd?.commandName} 입력 중` : countOk ? '피처 적용됨' : '대기' },
        { done, currentValue: `피처 ${matching.length}개` }
      ])
      return {
        status: done ? 'completed' : wrong || prereqWarn || (countOk && !healthy) ? 'warning' : 'in_progress',
        progressPct: done ? 100 : inCmd ? 55 : 15,
        headline: done ? '피처가 깔끔하게 적용되었습니다!' : '대상 모서리 또는 면을 선택해 피처를 완성하세요.',
        warningMessage: wrong
          ? `현재 '${cmd?.commandName}' 명령이 열려 있습니다. Esc로 닫고 안내된 도구를 실행하세요.`
          : prereqWarn
            ? prereqWarn
            : countOk && !healthy
              ? matching.find((m) => !m.healthy)?.error ||
                '타임라인 경고가 발생했습니다. 반지름/두께 값을 줄여보세요.'
              : undefined,
        subChecks: checks
      }
    }

    case 'manual_or_timeline': {
      const matching = snapshot.timeline.filter((t) => {
        const hay = `${t.entityType} ${t.name}`.toLowerCase()
        return rule.featureKeywords.some((kw) => hay.includes(kw.toLowerCase()))
      })
      const timelineOk =
        snapshot.timeline.length >= rule.minTimelineCount &&
        (rule.featureKeywords.length === 0 || matching.length > 0) &&
        snapshot.timeline.every((t) => t.healthy)
      const inCmd = commandMatches(cmd, rule.expectedCommandIds)
      const checks = buildChecksFromDefs(step, [
        { done: inCmd || timelineOk, currentValue: inCmd ? `${cmd?.commandName} 중` : timelineOk ? '감지됨' : '대기' },
        { done: timelineOk, currentValue: `타임라인 ${snapshot.timeline.length}개` }
      ])
      return {
        status: timelineOk && !inCmd ? 'completed' : 'in_progress',
        progressPct: timelineOk && !inCmd ? 100 : inCmd ? 50 : 15,
        headline: timelineOk && !inCmd ? '단계 조건이 충족되었습니다!' : '안내에 따라 작업을 진행하세요.',
        subChecks: checks
      }
    }
  }
}
