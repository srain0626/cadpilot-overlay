import { join } from 'node:path'
import { app, BrowserWindow, clipboard, globalShortcut, ipcMain, Menu, nativeImage, Tray } from 'electron'
import type {
  ActionFeedback,
  AntigravityHint,
  AppStatePayload,
  CadStep,
  CycloidCurveParams,
  PartRecipe,
  RecipeSource,
  StepOperation,
  TelemetrySnapshot,
  ThemeMode
} from '../shared/types'
import { FusionMcpClient } from './mcp/fusionMcpClient'
import { createEmptyTelemetry, CustomPointMapMm, TelemetryProbe } from './mcp/telemetryProbe'
import { buildCycloidCurveScript, FusionActions, validateCycloidParams } from './mcp/fusionActions'
import {
  captureStepBaseline,
  evaluateStep,
  recipeNeedsAssembly,
  reconcileCurriculumState,
  StepBaseline
} from './coach/stepEvaluator'
import { PRESET_RECIPES } from './coach/presets'
import { GuideFileWatcher } from './bridge/guideFileWatcher'
import { LocalBridgeServer } from './bridge/localBridgeServer'
import { OverlayManager } from './overlayManager'

const WORKSPACE_ROOT = app.isPackaged ? process.cwd() : process.cwd()
const BRIDGE_PORT = 27183

let hudWin: BrowserWindow | null = null
let coachWin: BrowserWindow | null = null
let tray: Tray | null = null

const mcpClient = new FusionMcpClient('http://127.0.0.1:27182/mcp')
const fusionActions = new FusionActions(mcpClient)
const overlayManager = new OverlayManager()

let currentRecipe: PartRecipe = PRESET_RECIPES[0]
let currentStepIndex = 0
let currentOperationIndex = 0
let detectedStepIndex = 0
let manualBrowseMode = false
let initialSyncPending = true
let manualCompletedIds = new Set<string>()
let completedStepIds = new Set<string>()
let autoAdvance = true
let hudVisible = true
let ghostActive = false
let theme: ThemeMode = 'obsidian'
let liveHint: AntigravityHint | null = null
let lastPushAt: number | null = null
let lastSource: string | null = null
let lastActionFeedback: ActionFeedback | null = null
let recentRecipes: Array<{
  id: string
  title: string
  source: RecipeSource
  createdAt: number
  stepCount: number
  recipe: PartRecipe
}> = PRESET_RECIPES.map((r) => ({
  id: r.id,
  title: r.title,
  source: r.source,
  createdAt: r.createdAt,
  stepCount: r.steps.length,
  recipe: r
}))

let latestTelemetry: TelemetrySnapshot = createEmptyTelemetry('Connecting...')
let stepBaseline: StepBaseline = captureStepBaseline(latestTelemetry)
let autoAdvanceTimer: NodeJS.Timeout | null = null

function getActiveStep(): CadStep {
  return currentRecipe.steps[currentStepIndex] ?? currentRecipe.steps[0]
}

function getActiveOperation(): StepOperation | undefined {
  const step = getActiveStep()
  const ops = step.operations
  if (!ops || ops.length === 0) return undefined
  const idx = Math.max(0, Math.min(ops.length - 1, currentOperationIndex))
  return ops[idx]
}

function getCustomPointsMm(): CustomPointMapMm {
  const map: CustomPointMapMm = {}
  const step = getActiveStep()
  const op = getActiveOperation()
  const target = op?.spatialTarget ?? step?.spatialTarget
  if (target?.kind === 'point3d' && target.point3dMm) {
    map['step_target'] = target.point3dMm
  }
  if (liveHint?.point3dMm) {
    map['hint_target'] = liveHint.point3dMm
  }
  return map
}

function buildStatePayload(): AppStatePayload {
  const step = getActiveStep()
  const opCount = step.operations?.length ?? 0
  const safeOpIdx = opCount > 0 ? Math.max(0, Math.min(opCount - 1, currentOperationIndex)) : 0
  const stepEval = evaluateStep(
    step,
    latestTelemetry,
    stepBaseline,
    completedStepIds,
    recipeNeedsAssembly(currentRecipe)
  )
  const projected = overlayManager.projectOverlayData(
    latestTelemetry,
    step,
    stepEval,
    liveHint,
    safeOpIdx
  )

  return {
    recipe: currentRecipe,
    currentStepIndex,
    currentOperationIndex: safeOpIdx,
    detectedStepIndex,
    manualBrowseMode,
    completedStepIds: Array.from(completedStepIds),
    autoAdvance,
    hudVisible,
    ghostActive,
    theme,
    telemetry: latestTelemetry,
    stepEval,
    projected,
    liveHint,
    bridgeStatus: {
      listening: bridgeServer.isListening(),
      port: BRIDGE_PORT,
      lastPushAt,
      lastSource
    },
    presets: PRESET_RECIPES.map((p) => ({
      id: p.id,
      title: p.title,
      subtitle: p.subtitle,
      difficulty: p.difficulty,
      estimatedMinutes: p.estimatedMinutes,
      targetDimensionsMm: p.targetDimensionsMm,
      stepCount: p.steps.length
    })),
    recentRecipes: recentRecipes.map((r) => ({
      id: r.id,
      title: r.title,
      source: r.source,
      buildMode: r.recipe.buildMode,
      createdAt: r.createdAt,
      stepCount: r.stepCount
    })),
    lastActionFeedback
  }
}

function broadcastState(): void {
  const payload = buildStatePayload()
  if (hudWin && !hudWin.isDestroyed()) {
    hudWin.webContents.send('cadpilot:state', payload)
  }
  if (coachWin && !coachWin.isDestroyed()) {
    coachWin.webContents.send('cadpilot:state', payload)
  }
}

function cancelAutoAdvance(): void {
  if (autoAdvanceTimer) {
    clearTimeout(autoAdvanceTimer)
    autoAdvanceTimer = null
  }
}

function setCurrentStep(index: number, isManualNavigation = true): void {
  cancelAutoAdvance()
  const clamped = Math.max(0, Math.min(currentRecipe.steps.length - 1, index))
  currentStepIndex = clamped
  currentOperationIndex = 0
  manualBrowseMode = isManualNavigation ? clamped !== detectedStepIndex : false
  stepBaseline = captureStepBaseline(latestTelemetry)
  broadcastState()
  void telemetryProbe.requestGeometryRefresh('step_change', false)
}

function setCurrentOperation(opIndex: number): void {
  const ops = getActiveStep().operations
  if (!ops || ops.length === 0) {
    currentOperationIndex = 0
    return
  }
  currentOperationIndex = Math.max(0, Math.min(ops.length - 1, opIndex))
  broadcastState()
  void telemetryProbe.requestGeometryRefresh('step_change', false)
}

function loadRecipeIntoSession(recipe: PartRecipe, sourceLabel: string, persistFile = false): void {
  cancelAutoAdvance()
  currentRecipe = recipe
  currentStepIndex = 0
  currentOperationIndex = 0
  detectedStepIndex = 0
  manualBrowseMode = false
  initialSyncPending = true
  manualCompletedIds = new Set<string>()
  completedStepIds = new Set<string>()
  ghostActive = false
  liveHint = null
  lastPushAt = Date.now()
  lastSource = sourceLabel
  stepBaseline = captureStepBaseline(latestTelemetry)

  recentRecipes = [
    {
      id: recipe.id,
      title: recipe.title,
      source: recipe.source,
      createdAt: recipe.createdAt,
      stepCount: recipe.steps.length,
      recipe
    },
    ...recentRecipes.filter((r) => r.id !== recipe.id)
  ].slice(0, 10)

  if (persistFile) {
    guideWatcher.saveRecipe(recipe)
  }

  lastActionFeedback = {
    ok: true,
    message: `'${recipe.title}' (${recipe.steps.length}단계) 가이드를 불러왔습니다.`,
    timestamp: Date.now()
  }

  bridgeServer.broadcastEvent('recipe_loaded', { id: recipe.id, title: recipe.title })
  broadcastState()
  void telemetryProbe.requestGeometryRefresh('recipe_loaded', false)
}

const guideWatcher = new GuideFileWatcher(WORKSPACE_ROOT, (recipe, sourceLabel) => {
  loadRecipeIntoSession(recipe, sourceLabel, false)
})

const bridgeServer = new LocalBridgeServer(
  {
    getState: () => buildStatePayload(),
    captureScreenshotBase64: async () => {
      const res = await mcpClient.captureScreenshot({
        width: 960,
        height: 540,
        transparentBackground: false,
        direction: 'current'
      })
      return res.ok && res.text ? res.text : null
    },
    loadRecipe: (recipe, sourceLabel) => {
      loadRecipeIntoSession(recipe, sourceLabel, true)
    },
    pushHint: (hint) => {
      liveHint = hint
      lastPushAt = Date.now()
      lastSource = 'Antigravity Hint'
      broadcastState()
      void telemetryProbe.requestGeometryRefresh('push_hint', false)
    },
    clearHint: () => {
      liveHint = null
      broadcastState()
    },
    navigateOrPatchStep: ({ stepIndex, markCompleted, patch }) => {
      if (markCompleted) {
        const activeId = getActiveStep().id
        manualCompletedIds.add(activeId)
        completedStepIds.add(activeId)
      }
      if (patch && typeof patch === 'object') {
        const targetIdx =
          typeof stepIndex === 'number'
            ? Math.max(0, Math.min(currentRecipe.steps.length - 1, stepIndex))
            : currentStepIndex
        currentRecipe = {
          ...currentRecipe,
          steps: currentRecipe.steps.map((s, idx) => (idx === targetIdx ? { ...s, ...patch } : s))
        }
      }
      if (typeof stepIndex === 'number') {
        setCurrentStep(stepIndex)
      } else {
        broadcastState()
      }
      return {
        stepIndex: currentStepIndex,
        totalSteps: currentRecipe.steps.length
      }
    }
  },
  BRIDGE_PORT
)

const telemetryProbe = new TelemetryProbe(
  mcpClient,
  getCustomPointsMm,
  () => getActiveStep()?.verify.kind === 'sketch_profile',
  (snapshot) => {
  latestTelemetry = snapshot
  overlayManager.syncWindowPlacement(snapshot, false)

  if (!stepBaseline.initialized && snapshot.connected) {
    stepBaseline = captureStepBaseline(snapshot)
  }

  if (snapshot.connected) {
    const rec = reconcileCurriculumState(currentRecipe, snapshot, manualCompletedIds, stepBaseline)
    detectedStepIndex = rec.detectedStepIndex
    completedStepIds = new Set<string>([...manualCompletedIds, ...rec.autoCompletedIds])

    if (autoAdvance && !manualBrowseMode && detectedStepIndex !== currentStepIndex) {
      if (!autoAdvanceTimer) {
        const delayMs = initialSyncPending ? 350 : 900
        autoAdvanceTimer = setTimeout(() => {
          autoAdvanceTimer = null
          const recheck = reconcileCurriculumState(
            currentRecipe,
            latestTelemetry,
            manualCompletedIds,
            stepBaseline
          )
          detectedStepIndex = recheck.detectedStepIndex
          completedStepIds = new Set<string>([...manualCompletedIds, ...recheck.autoCompletedIds])
          initialSyncPending = false
          if (autoAdvance && !manualBrowseMode && recheck.detectedStepIndex !== currentStepIndex) {
            setCurrentStep(recheck.detectedStepIndex, false)
          } else {
            broadcastState()
          }
        }, delayMs)
      }
    } else {
      cancelAutoAdvance()
      if (detectedStepIndex === currentStepIndex) {
        initialSyncPending = false
      }
    }
  } else {
    cancelAutoAdvance()
  }

  broadcastState()
})

function buildAntigravityHelpPrompt(): string {
  const step = getActiveStep()
  const evalRes = evaluateStep(step, latestTelemetry, stepBaseline, completedStepIds)
  return [
    `[CadPilot 현재 학습 상태 질문]`,
    `- 파트: ${currentRecipe.title} (${currentStepIndex + 1}/${currentRecipe.steps.length}단계: ${step.title})`,
    `- 현재 지침: ${step.actionKorean}`,
    `- 판정 상태: ${evalRes.status} (${evalRes.headline})`,
    `- Fusion 활성 명령: ${latestTelemetry.activeCommand?.commandName ?? '없음'} (${latestTelemetry.activeCommand?.commandId ?? ''})`,
    `- 스케치 모드: ${latestTelemetry.isInSketch ? '예' : '아니오'} | 스케치 ${latestTelemetry.sketches.length}개 | 바디 ${latestTelemetry.bodies.length}개`,
    ``,
    `get-state.mjs --screenshot guides/latest-fusion.png 로 현재 Fusion 화면을 확인하고, 다음 행동을 3D 마커 힌트(push-hint.mjs)로 알려줘.`
  ].join('\n')
}

function loadRendererWindow(win: BrowserWindow, mode: 'hud' | 'coach'): void {
  if (!app.isPackaged && process.env['ELECTRON_RENDERER_URL']) {
    const url = new URL(process.env['ELECTRON_RENDERER_URL'])
    url.searchParams.set('window', mode)
    void win.loadURL(url.toString())
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'), {
      search: `window=${mode}`
    })
  }
}

function createWindows(): void {
  const preloadPath = join(__dirname, '../preload/index.js')

  hudWin = new BrowserWindow({
    width: 1280,
    height: 800,
    x: 0,
    y: 0,
    transparent: true,
    frame: false,
    hasShadow: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    skipTaskbar: true,
    focusable: false,
    alwaysOnTop: true,
    show: false,
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })

  hudWin.setAlwaysOnTop(true, 'screen-saver')
  hudWin.setIgnoreMouseEvents(true)
  hudWin.once('ready-to-show', () => {
    if (hudWin && hudVisible) hudWin.showInactive()
    broadcastState()
  })
  loadRendererWindow(hudWin, 'hud')

  coachWin = new BrowserWindow({
    width: 436,
    height: 710,
    transparent: true,
    frame: false,
    hasShadow: false,
    resizable: true,
    minWidth: 380,
    minHeight: 72,
    alwaysOnTop: true,
    show: false,
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })

  coachWin.setAlwaysOnTop(true, 'floating')
  coachWin.once('ready-to-show', () => {
    coachWin?.show()
    broadcastState()
  })
  coachWin.on('closed', () => {
    app.quit()
  })
  loadRendererWindow(coachWin, 'coach')

  overlayManager.attachWindows(hudWin, coachWin)
  overlayManager.syncWindowPlacement(latestTelemetry, true)
}

function createTray(): void {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#0d1113"/><circle cx="16" cy="16" r="8" fill="none" stroke="#ff6b24" stroke-width="2.5"/><circle cx="16" cy="16" r="2.5" fill="#ff6b24"/></svg>`
  const icon = nativeImage.createFromDataURL(
    `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`
  )
  tray = new Tray(icon)
  tray.setToolTip('CadPilot Overlay — Fusion 360 Step Coach')
  const menu = Menu.buildFromTemplate([
    {
      label: '코치 창 보이기/숨기기',
      click: () => {
        if (!coachWin) return
        if (coachWin.isVisible()) coachWin.hide()
        else coachWin.show()
      }
    },
    {
      label: '공간 HUD 오버레이 토글 (Alt+O)',
      click: () => {
        hudVisible = !hudVisible
        if (hudWin) {
          if (hudVisible) hudWin.showInactive()
          else hudWin.hide()
        }
        broadcastState()
      }
    },
    {
      label: '창 위치 Fusion 모니터로 재정렬',
      click: () => overlayManager.resetPositions(latestTelemetry)
    },
    { type: 'separator' },
    { label: '종료', click: () => app.quit() }
  ])
  tray.setContextMenu(menu)
}

function registerShortcuts(): void {
  globalShortcut.register('Alt+Right', () => {
    setCurrentStep(currentStepIndex + 1)
  })
  globalShortcut.register('Alt+Left', () => {
    setCurrentStep(currentStepIndex - 1)
  })
  globalShortcut.register('Alt+Down', () => {
    setCurrentOperation(currentOperationIndex + 1)
  })
  globalShortcut.register('Alt+Up', () => {
    setCurrentOperation(currentOperationIndex - 1)
  })
  globalShortcut.register('Alt+O', () => {
    hudVisible = !hudVisible
    if (hudWin && !hudWin.isDestroyed()) {
      if (hudVisible) hudWin.showInactive()
      else hudWin.hide()
    }
    broadcastState()
  })
  globalShortcut.register('Alt+G', () => {
    void handleToggleGhost()
  })
  globalShortcut.register('Alt+R', () => {
    void handleRefreshTelemetry()
  })
  globalShortcut.register('Alt+H', () => {
    clipboard.writeText(buildAntigravityHelpPrompt())
    lastActionFeedback = {
      ok: true,
      message: '현재 Fusion 상태 + 질문 프롬프트를 클립보드에 복사했습니다. Antigravity에 붙여넣으세요!',
      timestamp: Date.now()
    }
    broadcastState()
  })
}

async function handleRefreshTelemetry(): Promise<void> {
  const snap = await telemetryProbe.requestGeometryRefresh('manual', true)
  lastActionFeedback = snap.telemetryMode === 'degraded'
    ? {
        ok: false,
        message: snap.geometryWarning || 'Fusion 360 재시작 또는 CadPilot 애드인이 필요합니다.',
        timestamp: Date.now()
      }
    : {
        ok: snap.connected,
        message: snap.connected
          ? `Fusion 360 상태를 새로고침했습니다 (${snap.telemetryMode === 'addin' ? 'Add-In' : 'MCP Smart'}).`
          : 'Fusion 360에 연결할 수 없습니다.',
        timestamp: Date.now()
      }
  broadcastState()
}

async function handleToggleGhost(): Promise<void> {
  telemetryProbe.setPaused(true)
  try {
    const res = await fusionActions.toggleGhost(currentRecipe, !ghostActive, latestTelemetry)
    ghostActive = res.active
    lastActionFeedback = res.feedback
  } finally {
    telemetryProbe.setPaused(false)
    await telemetryProbe.requestGeometryRefresh('ghost_toggle', true)
    broadcastState()
  }
}

function registerIpcHandlers(): void {
  ipcMain.handle('cadpilot:getState', () => buildStatePayload())

  ipcMain.handle('cadpilot:selectPreset', (_e, id: string) => {
    const found =
      PRESET_RECIPES.find((p) => p.id === id) ?? recentRecipes.find((r) => r.id === id)?.recipe
    if (found) {
      loadRecipeIntoSession(found, found.source === 'preset' ? '내장 실전 파트' : '최근 기록', false)
    }
    return buildStatePayload()
  })

  ipcMain.handle('cadpilot:setStep', (_e, idx: number) => {
    setCurrentStep(Number(idx))
    return buildStatePayload()
  })

  ipcMain.handle('cadpilot:nextStep', () => {
    setCurrentStep(currentStepIndex + 1)
    return buildStatePayload()
  })

  ipcMain.handle('cadpilot:prevStep', () => {
    setCurrentStep(currentStepIndex - 1)
    return buildStatePayload()
  })

  ipcMain.handle('cadpilot:setOperation', (_e, idx: number) => {
    setCurrentOperation(Number(idx))
    return buildStatePayload()
  })

  ipcMain.handle('cadpilot:nextOperation', () => {
    setCurrentOperation(currentOperationIndex + 1)
    return buildStatePayload()
  })

  ipcMain.handle('cadpilot:prevOperation', () => {
    setCurrentOperation(currentOperationIndex - 1)
    return buildStatePayload()
  })

  ipcMain.handle('cadpilot:markStepDone', (_e, done: boolean) => {
    const id = getActiveStep().id
    if (done) {
      manualCompletedIds.add(id)
      completedStepIds.add(id)
    } else {
      manualCompletedIds.delete(id)
      completedStepIds.delete(id)
    }
    broadcastState()
    return buildStatePayload()
  })

  ipcMain.handle('cadpilot:resetProgress', () => {
    cancelAutoAdvance()
    manualCompletedIds = new Set<string>()
    completedStepIds = new Set<string>()
    manualBrowseMode = false
    currentStepIndex = 0
    currentOperationIndex = 0
    stepBaseline = captureStepBaseline(latestTelemetry)
    lastActionFeedback = {
      ok: true,
      message: '진행 상태를 1단계부터 다시 시작하도록 초기화했습니다.',
      timestamp: Date.now()
    }
    broadcastState()
    return buildStatePayload()
  })

  ipcMain.handle('cadpilot:syncToDetectedStep', () => {
    manualBrowseMode = false
    setCurrentStep(detectedStepIndex, false)
    return buildStatePayload()
  })

  ipcMain.handle('cadpilot:setAutoAdvance', (_e, enabled: boolean) => {
    autoAdvance = Boolean(enabled)
    if (autoAdvance) {
      manualBrowseMode = false
    }
    broadcastState()
    return buildStatePayload()
  })

  ipcMain.handle('cadpilot:setHudVisible', (_e, visible: boolean) => {
    hudVisible = Boolean(visible)
    if (hudWin && !hudWin.isDestroyed()) {
      if (hudVisible) hudWin.showInactive()
      else hudWin.hide()
    }
    broadcastState()
    return buildStatePayload()
  })

  ipcMain.handle('cadpilot:setTheme', (_e, nextTheme: ThemeMode) => {
    theme = nextTheme === 'mist' ? 'mist' : 'obsidian'
    broadcastState()
    return buildStatePayload()
  })

  ipcMain.handle('cadpilot:toggleGhost', async () => {
    await handleToggleGhost()
    return buildStatePayload()
  })

  ipcMain.handle('cadpilot:showMe', async () => {
    telemetryProbe.setPaused(true)
    try {
      lastActionFeedback = await fusionActions.executeShowMe(getActiveStep(), latestTelemetry)
    } finally {
      telemetryProbe.setPaused(false)
      await telemetryProbe.requestGeometryRefresh('show_me', true)
      broadcastState()
    }
    return buildStatePayload()
  })

  ipcMain.handle('cadpilot:undo', async () => {
    telemetryProbe.setPaused(true)
    try {
      lastActionFeedback = await fusionActions.undo(latestTelemetry)
    } finally {
      telemetryProbe.setPaused(false)
      await telemetryProbe.requestGeometryRefresh('undo', true)
      broadcastState()
    }
    return buildStatePayload()
  })

  ipcMain.handle('cadpilot:fitCamera', async () => {
    telemetryProbe.setPaused(true)
    try {
      lastActionFeedback = await fusionActions.fitCamera(latestTelemetry)
    } finally {
      telemetryProbe.setPaused(false)
      await telemetryProbe.requestGeometryRefresh('fit_camera', true)
      broadcastState()
    }
    return buildStatePayload()
  })

  ipcMain.handle('cadpilot:refreshTelemetry', async () => {
    await handleRefreshTelemetry()
    return buildStatePayload()
  })

  ipcMain.handle('cadpilot:generateCycloidCurve', async (_e, params: CycloidCurveParams) => {
    telemetryProbe.setPaused(true)
    try {
      lastActionFeedback = await fusionActions.generateCycloidCurve(params, latestTelemetry)
    } finally {
      telemetryProbe.setPaused(false)
      await telemetryProbe.requestGeometryRefresh('cycloid_generated', true)
      broadcastState()
    }
    return buildStatePayload()
  })

  ipcMain.handle('cadpilot:copyCycloidScript', (_e, params: CycloidCurveParams) => {
    const check = validateCycloidParams(params)
    if (!check.ok) {
      lastActionFeedback = {
        ok: false,
        message: check.error || '유효하지 않은 사이클로이드 치수입니다.',
        timestamp: Date.now()
      }
      broadcastState()
      return lastActionFeedback
    }
    clipboard.writeText(buildCycloidCurveScript(params))
    lastActionFeedback = {
      ok: true,
      message: `사이클로이드 곡선 Python 스크립트(${Math.round(params.lobes)}로브)를 클립보드에 복사했습니다.`,
      timestamp: Date.now()
    }
    broadcastState()
    return lastActionFeedback
  })

  ipcMain.handle('cadpilot:clearHint', () => {
    liveHint = null
    broadcastState()
    return buildStatePayload()
  })

  ipcMain.handle('cadpilot:copyAntigravityPrompt', () => {
    clipboard.writeText(buildAntigravityHelpPrompt())
    lastActionFeedback = {
      ok: true,
      message: '현재 상태 질문 프롬프트를 클립보드에 복사했습니다. Antigravity 채팅창에 붙여넣으세요!',
      timestamp: Date.now()
    }
    broadcastState()
    return buildStatePayload()
  })

  ipcMain.handle('cadpilot:setCoachCollapsed', (_e, collapsed: boolean) => {
    overlayManager.setCoachCollapsed(Boolean(collapsed))
    return overlayManager.isCoachCollapsed()
  })

  ipcMain.handle('cadpilot:resetWindowPositions', () => {
    overlayManager.resetPositions(latestTelemetry)
    return true
  })

  ipcMain.handle('cadpilot:minimizeCoach', () => {
    coachWin?.minimize()
  })

  ipcMain.handle('cadpilot:quitApp', () => {
    app.quit()
  })
}

app.whenReady().then(async () => {
  const savedGuides = guideWatcher.listSavedGuides()
  const existing = guideWatcher.tryLoadExisting()
  const merged = new Map<string, PartRecipe>()

  if (existing) {
    currentRecipe = existing
    lastSource = 'guides/active-guide.json'
    lastPushAt = existing.createdAt
    merged.set(existing.id, existing)
  }
  for (const g of savedGuides) {
    if (!merged.has(g.id)) merged.set(g.id, g)
  }
  for (const r of recentRecipes) {
    if (!merged.has(r.id)) merged.set(r.id, r.recipe)
  }
  recentRecipes = Array.from(merged.values()).map((recipe) => ({
    id: recipe.id,
    title: recipe.title,
    source: recipe.source,
    createdAt: recipe.createdAt,
    stepCount: recipe.steps.length,
    recipe
  }))

  registerIpcHandlers()
  createWindows()
  createTray()
  registerShortcuts()

  await bridgeServer.start()
  guideWatcher.start()
  telemetryProbe.start()
  broadcastState()
})

app.on('will-quit', () => {
  cancelAutoAdvance()
  globalShortcut.unregisterAll()
  telemetryProbe.stop()
  guideWatcher.stop()
  bridgeServer.stop()
})
