import type {
  BodyVisibilityPrep,
  BuildMode,
  CadStep,
  CycloidCurveParams,
  HardwareSpecItem,
  OperationParam,
  PartRecipe,
  RecipeSource,
  StepOperation,
  VerificationRule
} from '../../shared/types'

const VALID_VERIFY_KINDS = new Set<VerificationRule['kind']>([
  'in_sketch',
  'sketch_profile',
  'sketch_finished',
  'active_command',
  'body_count',
  'timeline_feature',
  'body_volume_decreased',
  'manual_or_timeline'
])

export function normalizeRecipe(raw: unknown, defaultSource: RecipeSource = 'antigravity'): PartRecipe {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Recipe payload must be a JSON object.')
  }
  const obj = raw as Record<string, unknown>
  const title = typeof obj.title === 'string' ? obj.title.trim() : ''
  if (!title) {
    throw new Error('Recipe missing required string field "title".')
  }
  if (!Array.isArray(obj.steps) || obj.steps.length === 0) {
    throw new Error('Recipe must contain a non-empty "steps" array.')
  }

  const dimsRaw = (obj.targetDimensionsMm && typeof obj.targetDimensionsMm === 'object'
    ? obj.targetDimensionsMm
    : {}) as Record<string, unknown>

  const steps: CadStep[] = obj.steps.map((s, idx) => {
    if (!s || typeof s !== 'object') {
      throw new Error(`Step[${idx}] must be an object.`)
    }
    const st = s as Record<string, unknown>
    const stepTitle = typeof st.title === 'string' ? st.title.trim() : `Step ${idx + 1}`
    const actionKorean = typeof st.actionKorean === 'string' ? st.actionKorean.trim() : ''
    if (!actionKorean) {
      throw new Error(`Step[${idx}] ("${stepTitle}") missing required "actionKorean".`)
    }

    const verifyRaw = (st.verify && typeof st.verify === 'object'
      ? st.verify
      : { kind: 'manual_or_timeline', featureKeywords: [], minTimelineCount: idx + 1 }) as Record<
      string,
      unknown
    >
    const kind = String(verifyRaw.kind ?? 'manual_or_timeline') as VerificationRule['kind']
    if (!VALID_VERIFY_KINDS.has(kind)) {
      throw new Error(`Step[${idx}] has unsupported verify.kind "${kind}".`)
    }

    const checklist = Array.isArray(st.checklist)
      ? st.checklist.map((c, cIdx) => {
          if (typeof c === 'string') return { id: `c-${cIdx}`, label: c }
          const cObj = c as Record<string, unknown>
          return {
            id: typeof cObj.id === 'string' ? cObj.id : `c-${cIdx}`,
            label: typeof cObj.label === 'string' ? cObj.label : `체크 ${cIdx + 1}`
          }
        })
      : [{ id: 'c-0', label: stepTitle }]

    const visibilityPrep: BodyVisibilityPrep | undefined =
      st.visibilityPrep && typeof st.visibilityPrep === 'object'
        ? (() => {
            const vp = st.visibilityPrep as Record<string, unknown>
            const reason = typeof vp.reason === 'string' ? vp.reason.trim() : ''
            const show = Array.isArray(vp.show)
              ? vp.show.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
              : undefined
            const hide = Array.isArray(vp.hide)
              ? vp.hide.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
              : undefined
            return reason || (show && show.length > 0) || (hide && hide.length > 0)
              ? { show, hide, reason: reason || '작업 전 본체 가시성을 확인하세요.' }
              : undefined
          })()
        : undefined

    const operations: StepOperation[] | undefined = Array.isArray(st.operations)
      ? st.operations
          .filter((op): op is Record<string, unknown> => Boolean(op && typeof op === 'object'))
          .map((op, opIdx) => {
            const params: OperationParam[] = Array.isArray(op.params)
              ? op.params
                  .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object'))
                  .map((p) => ({
                    label: typeof p.label === 'string' ? p.label.trim() : '',
                    value: typeof p.value === 'string' ? p.value.trim() : '',
                    emphasis:
                      p.emphasis === 'primary' || p.emphasis === 'warn' || p.emphasis === 'muted'
                        ? p.emphasis
                        : undefined
                  }))
                  .filter((p) => p.label.length > 0 || p.value.length > 0)
              : []
            return {
              id: typeof op.id === 'string' && op.id.trim() ? op.id.trim() : `op-${idx + 1}-${opIdx + 1}`,
              order: opIdx + 1,
              title: typeof op.title === 'string' ? op.title.trim() : `작업 ${opIdx + 1}`,
              tool: typeof op.tool === 'string' ? op.tool.trim() : '',
              toolPath: typeof op.toolPath === 'string' ? op.toolPath.trim() : '',
              shortcut: typeof op.shortcut === 'string' && op.shortcut.trim() ? op.shortcut.trim() : undefined,
              planeOrFace: typeof op.planeOrFace === 'string' ? op.planeOrFace.trim() : '',
              selectionNote:
                typeof op.selectionNote === 'string' && op.selectionNote.trim()
                  ? op.selectionNote.trim()
                  : undefined,
              operationMode:
                typeof op.operationMode === 'string' && op.operationMode.trim()
                  ? op.operationMode.trim()
                  : undefined,
              params,
              hardwareRef:
                typeof op.hardwareRef === 'string' && op.hardwareRef.trim()
                  ? op.hardwareRef.trim()
                  : undefined,
              caution:
                typeof op.caution === 'string' && op.caution.trim() ? op.caution.trim() : undefined,
              toolbarHint:
                op.toolbarHint && typeof op.toolbarHint === 'object'
                  ? (op.toolbarHint as StepOperation['toolbarHint'])
                  : undefined,
              spatialTarget:
                op.spatialTarget && typeof op.spatialTarget === 'object'
                  ? (op.spatialTarget as StepOperation['spatialTarget'])
                  : undefined
            }
          })
      : undefined

    return {
      id: typeof st.id === 'string' && st.id.trim() ? st.id.trim() : `step-${idx + 1}`,
      index: idx,
      title: stepTitle,
      conceptWhy:
        typeof st.conceptWhy === 'string' && st.conceptWhy.trim()
          ? st.conceptWhy.trim()
          : '실제 형상을 만들며 CAD 핵심 원리를 익힙니다.',
      actionKorean,
      menuPath: typeof st.menuPath === 'string' ? st.menuPath : '디자인 작업공간',
      englishTerm: typeof st.englishTerm === 'string' ? st.englishTerm : '',
      shortcut: typeof st.shortcut === 'string' ? st.shortcut : undefined,
      targetValues: Array.isArray(st.targetValues)
        ? (st.targetValues as Array<{ label: string; value: string }>)
        : undefined,
      checklist,
      spatialTarget:
        st.spatialTarget && typeof st.spatialTarget === 'object'
          ? (st.spatialTarget as CadStep['spatialTarget'])
          : undefined,
      toolbarHint:
        st.toolbarHint && typeof st.toolbarHint === 'object'
          ? (st.toolbarHint as CadStep['toolbarHint'])
          : undefined,
      verify: verifyRaw as unknown as VerificationRule,
      showMeScript: typeof st.showMeScript === 'string' ? st.showMeScript : undefined,
      tips: Array.isArray(st.tips) ? st.tips.filter((t): t is string => typeof t === 'string') : undefined,
      visibilityPrep,
      operations: operations && operations.length > 0 ? operations : undefined,
      verifyCheckNote:
        typeof st.verifyCheckNote === 'string' && st.verifyCheckNote.trim()
          ? st.verifyCheckNote.trim()
          : undefined
    }
  })

  const buildMode: BuildMode | undefined =
    obj.buildMode === 'production'
      ? 'production'
      : obj.buildMode === 'concept'
        ? 'concept'
        : undefined

  const hardwareSpecs: HardwareSpecItem[] | undefined = Array.isArray(obj.hardwareSpecs)
    ? obj.hardwareSpecs
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .map((item) => ({
          part: typeof item.part === 'string' ? item.part.trim() : '',
          spec: typeof item.spec === 'string' ? item.spec.trim() : '',
          qty: typeof item.qty === 'string' && item.qty.trim() ? item.qty.trim() : undefined,
          fitNote:
            typeof item.fitNote === 'string' && item.fitNote.trim() ? item.fitNote.trim() : undefined
        }))
        .filter((item) => item.part.length > 0 && item.spec.length > 0)
    : undefined

  const cycloidRaw =
    obj.cycloidParams && typeof obj.cycloidParams === 'object'
      ? (obj.cycloidParams as Record<string, unknown>)
      : null

  const cycloidParams: CycloidCurveParams | undefined = cycloidRaw
    ? {
        lobes: Number(cycloidRaw.lobes) || 10,
        pitchRadiusMm: Number(cycloidRaw.pitchRadiusMm) || 28,
        pinDiameterMm: Number(cycloidRaw.pinDiameterMm) || 5,
        eccentricityMm: Number(cycloidRaw.eccentricityMm) || 1.5,
        clearanceMm: Number.isFinite(Number(cycloidRaw.clearanceMm))
          ? Number(cycloidRaw.clearanceMm)
          : 0.15,
        zOffsetMm: Number.isFinite(Number(cycloidRaw.zOffsetMm))
          ? Number(cycloidRaw.zOffsetMm)
          : 6.2,
        applyEccentricShift:
          typeof cycloidRaw.applyEccentricShift === 'boolean'
            ? cycloidRaw.applyEccentricShift
            : true,
        samplePoints: Number(cycloidRaw.samplePoints) || 110,
        includeHoles:
          typeof cycloidRaw.includeHoles === 'boolean' ? cycloidRaw.includeHoles : true,
        centerHoleDiameterMm: Number(cycloidRaw.centerHoleDiameterMm) || 21,
        outputPinCount: Number(cycloidRaw.outputPinCount) || 5,
        outputPitchRadiusMm: Number(cycloidRaw.outputPitchRadiusMm) || 17,
        outputPinDiameterMm: Number(cycloidRaw.outputPinDiameterMm) || 4
      }
    : undefined

  return {
    id:
      typeof obj.id === 'string' && obj.id.trim()
        ? obj.id.trim()
        : `agy-${Date.now().toString(36)}`,
    title,
    subtitle: typeof obj.subtitle === 'string' ? obj.subtitle : 'Antigravity 맞춤 실전 CAD 가이드',
    difficulty: obj.difficulty === 'intermediate' ? 'intermediate' : 'beginner',
    buildMode,
    estimatedMinutes:
      typeof obj.estimatedMinutes === 'number' && obj.estimatedMinutes > 0
        ? obj.estimatedMinutes
        : Math.max(5, steps.length * 2),
    source: obj.source === 'preset' ? 'preset' : defaultSource,
    targetDimensionsMm: {
      width: Number(dimsRaw.width) || 60,
      depth: Number(dimsRaw.depth) || 60,
      height: Number(dimsRaw.height) || 30
    },
    summary:
      typeof obj.summary === 'string'
        ? obj.summary
        : `${title}를 직접 모델링하면서 Fusion 360 기초 공정을 학습합니다.`,
    units: 'mm',
    hardwareSpecs: hardwareSpecs && hardwareSpecs.length > 0 ? hardwareSpecs : undefined,
    cycloidParams,
    ghostScript: typeof obj.ghostScript === 'string' ? obj.ghostScript : undefined,
    steps,
    createdAt: typeof obj.createdAt === 'number' ? obj.createdAt : Date.now()
  }
}
