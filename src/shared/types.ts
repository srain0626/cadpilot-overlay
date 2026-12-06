export type DifficultyLevel = 'beginner' | 'intermediate'
export type RecipeSource = 'preset' | 'antigravity'
export type BuildMode = 'concept' | 'production'
export type ThemeMode = 'obsidian' | 'mist'

export interface CycloidCurveParams {
  lobes: number
  pitchRadiusMm: number
  pinDiameterMm: number
  eccentricityMm: number
  clearanceMm: number
  zOffsetMm: number
  applyEccentricShift: boolean
  samplePoints: number
  includeHoles: boolean
  centerHoleDiameterMm: number
  outputPinCount: number
  outputPitchRadiusMm: number
  outputPinDiameterMm: number
}

export interface TargetDimensionsMm {
  width: number
  depth: number
  height: number
}

export interface SubCheckSpec {
  id: string
  label: string
}

export type SpatialTargetKind =
  | 'origin'
  | 'xy_plane'
  | 'xz_plane'
  | 'yz_plane'
  | 'active_profile'
  | 'latest_body_top'
  | 'latest_body_center'
  | 'point3d'

export interface SpatialTargetSpec {
  kind: SpatialTargetKind
  point3dMm?: [number, number, number]
  label: string
  sublabel?: string
}

export type ToolbarZone =
  | 'sketch_create'
  | 'sketch_rect'
  | 'sketch_circle'
  | 'sketch_line'
  | 'sketch_dim'
  | 'sketch_finish'
  | 'solid_extrude'
  | 'solid_fillet'
  | 'solid_chamfer'
  | 'solid_shell'
  | 'solid_hole'
  | 'construct_plane'
  | 'sketch_pattern'
  | 'solid_pattern'
  | 'modify_move'
  | 'assemble_joint'
  | 'assemble_motion'
  | 'custom'

export interface ToolbarHintSpec {
  zone: ToolbarZone
  label: string
  relativeXRatio?: number
}

export type VerificationRule =
  | {
      kind: 'in_sketch'
      expectedCommandIds?: string[]
      minSketchesAfter?: number
    }
  | {
      kind: 'sketch_profile'
      minProfiles: number
      minCurves?: number
      minCircles?: number
      minSplines?: number
      requireFinished?: boolean
      approxWidthMm?: number
      approxHeightMm?: number
      toleranceMm?: number
    }
  | {
      kind: 'sketch_finished'
      minSketches: number
    }
  | {
      kind: 'active_command'
      commandIds: string[]
      expectedDistanceMm?: number
      toleranceMm?: number
      expectedOperation?: 'new_body' | 'join' | 'cut'
    }
  | {
      kind: 'body_count'
      minBodies: number
      maxBodies?: number
      minHeightMm?: number
      maxHeightMm?: number
      approxSizeMm?: [number, number, number]
      footprintMm?: [number, number]
      minFaces?: number
      toleranceMm?: number
      approxCenterMm?: [number, number, number]
      centerToleranceMm?: number
      maxVolumeCm3?: number
    }
  | {
      kind: 'timeline_feature'
      featureTypeIncludes: string
      minCount: number
      expectedCommandIds?: string[]
    }
  | {
      kind: 'body_volume_decreased'
      baselineBodyIndex?: number
      expectedCommandIds?: string[]
    }
  | {
      kind: 'manual_or_timeline'
      featureKeywords: string[]
      minTimelineCount: number
      expectedCommandIds?: string[]
    }

export interface TargetValueBadge {
  label: string
  value: string
}

export interface OperationParam {
  label: string
  value: string
  emphasis?: 'primary' | 'warn' | 'muted'
}

export interface StepOperation {
  id: string
  order: number
  title: string
  tool: string
  toolPath: string
  shortcut?: string
  planeOrFace: string
  selectionNote?: string
  operationMode?: string
  params: OperationParam[]
  hardwareRef?: string
  caution?: string
  toolbarHint?: ToolbarHintSpec
  spatialTarget?: SpatialTargetSpec
}

export interface BodyVisibilityPrep {
  show?: string[]
  hide?: string[]
  reason: string
}

export interface CadStep {
  id: string
  index: number
  title: string
  conceptWhy: string
  actionKorean: string
  menuPath: string
  englishTerm: string
  shortcut?: string
  targetValues?: TargetValueBadge[]
  checklist: SubCheckSpec[]
  spatialTarget?: SpatialTargetSpec
  toolbarHint?: ToolbarHintSpec
  verify: VerificationRule
  showMeScript?: string
  tips?: string[]
  visibilityPrep?: BodyVisibilityPrep
  operations?: StepOperation[]
  verifyCheckNote?: string
}

export interface HardwareSpecItem {
  part: string
  spec: string
  qty?: string
  fitNote?: string
}

export interface PartRecipe {
  id: string
  title: string
  subtitle: string
  difficulty: DifficultyLevel
  buildMode?: BuildMode
  estimatedMinutes: number
  source: RecipeSource
  targetDimensionsMm: TargetDimensionsMm
  summary: string
  units: 'mm'
  hardwareSpecs?: HardwareSpecItem[]
  cycloidParams?: CycloidCurveParams
  ghostScript?: string
  steps: CadStep[]
  createdAt: number
}

export interface ActiveCommandInput {
  name: string
  type: string
  value?: unknown
  expression?: string
  enum?: string[]
  selectionCount?: number
  selections?: Array<{
    entityType: string
    selectionPoint?: [number, number, number]
  }>
}

export interface ActiveCommandInfo {
  commandId: string
  commandName: string
  isDefaultCommand: boolean
  tooltip?: string
  inputs?: ActiveCommandInput[]
}

export interface ViewportBounds {
  width: number
  height: number
  screenTopLeft: [number, number]
  screenBottomRight: [number, number]
  originScreen: [number, number] | null
  xyPlaneScreen: [number, number] | null
  xzPlaneScreen: [number, number] | null
  yzPlaneScreen: [number, number] | null
}

export interface SketchProfileTelemetry {
  sizeMm: [number, number, number]
  centerScreen: [number, number] | null
}

export interface SketchTelemetry {
  name: string
  curveCount: number
  lineCount: number
  circleCount: number
  arcCount: number
  splineCount?: number
  dimensionCount: number
  profileCount: number
  isFullyConstrained: boolean
  profiles: SketchProfileTelemetry[]
}

export interface BodyTelemetry {
  name: string
  isVisible: boolean
  faceCount: number
  edgeCount: number
  volumeCm3: number
  sizeMm: [number, number, number]
  centerMm?: [number, number, number]
  centerScreen: [number, number] | null
  topFaceScreen: [number, number] | null
}

export interface TimelineItemTelemetry {
  index: number
  name: string
  entityType: string
  healthy: boolean
  error: string
}

export type TelemetryMode = 'addin' | 'mcp_smart' | 'degraded' | 'offline'
export type DesignIntentKind = 'part' | 'assembly' | 'hybrid' | 'unknown'

export interface TelemetrySnapshot {
  connected: boolean
  telemetryMode: TelemetryMode
  designIntent?: DesignIntentKind
  scriptCallsCount: number
  geometryWarning?: string
  fusionVersion: string
  docName: string
  workspace: string
  units: string
  isInSketch: boolean
  activeEditType: string | null
  activeCommand: ActiveCommandInfo | null
  viewport: ViewportBounds | null
  activeSketch: SketchTelemetry | null
  sketches: SketchTelemetry[]
  bodies: BodyTelemetry[]
  timeline: TimelineItemTelemetry[]
  customAnchors: Record<string, [number, number] | null>
  timestamp: number
  error?: string
}

export interface SubCheckResult {
  id: string
  label: string
  done: boolean
  currentValue?: string
}

export interface StepEvalResult {
  status: 'pending' | 'in_progress' | 'warning' | 'completed'
  progressPct: number
  headline: string
  warningMessage?: string
  subChecks: SubCheckResult[]
}

export interface ProjectedMarker {
  id: string
  role: 'step_target' | 'hint_target'
  localX: number
  localY: number
  label: string
  sublabel?: string
  valueChip?: string
  toolChip?: string
  state: 'active' | 'completed' | 'warning'
}

export interface ProjectedToolbarHint {
  localX: number
  localY: number
  label: string
  zone: ToolbarZone
  shortcut?: string
  operationMode?: string
  toolName?: string
}

export interface ProjectedViewportRect {
  x: number
  y: number
  width: number
  height: number
}

export interface ProjectedOverlayData {
  hudWidth: number
  hudHeight: number
  viewportRect: ProjectedViewportRect | null
  markers: ProjectedMarker[]
  toolbarHint: ProjectedToolbarHint | null
  activeOperationIndex: number
  operationCount: number
}

export interface AntigravityHint {
  id: string
  message: string
  severity: 'info' | 'tip' | 'warning'
  point3dMm?: [number, number, number]
  toolbarHint?: ToolbarHintSpec
  createdAt: number
}

export interface BridgeStatus {
  listening: boolean
  port: number
  lastPushAt: number | null
  lastSource: string | null
}

export interface ActionFeedback {
  ok: boolean
  message: string
  timestamp: number
}

export interface AppStatePayload {
  recipe: PartRecipe
  currentStepIndex: number
  currentOperationIndex: number
  detectedStepIndex: number
  manualBrowseMode: boolean
  completedStepIds: string[]
  autoAdvance: boolean
  hudVisible: boolean
  ghostActive: boolean
  theme: ThemeMode
  telemetry: TelemetrySnapshot
  stepEval: StepEvalResult
  projected: ProjectedOverlayData
  liveHint: AntigravityHint | null
  bridgeStatus: BridgeStatus
  presets: Array<{
    id: string
    title: string
    subtitle: string
    difficulty: DifficultyLevel
    estimatedMinutes: number
    targetDimensionsMm: TargetDimensionsMm
    stepCount: number
  }>
  recentRecipes: Array<{
    id: string
    title: string
    source: RecipeSource
    buildMode?: BuildMode
    createdAt: number
    stepCount: number
  }>
  lastActionFeedback: ActionFeedback | null
}
