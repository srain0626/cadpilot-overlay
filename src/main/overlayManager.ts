import { BrowserWindow, screen } from 'electron'
import type {
  AntigravityHint,
  CadStep,
  ProjectedMarker,
  ProjectedOverlayData,
  ProjectedToolbarHint,
  ProjectedViewportRect,
  SpatialTargetSpec,
  StepEvalResult,
  TelemetrySnapshot,
  ToolbarZone
} from '../shared/types'

const DEFAULT_TOOLBAR_X: Record<ToolbarZone, number> = {
  sketch_create: 0.055,
  sketch_line: 0.075,
  sketch_rect: 0.095,
  sketch_circle: 0.118,
  sketch_pattern: 0.165,
  sketch_dim: 0.21,
  sketch_finish: 0.72,
  solid_extrude: 0.085,
  solid_hole: 0.145,
  solid_pattern: 0.175,
  solid_fillet: 0.24,
  solid_chamfer: 0.26,
  solid_shell: 0.3,
  modify_move: 0.34,
  assemble_joint: 0.38,
  assemble_motion: 0.395,
  construct_plane: 0.42,
  custom: 0.5
}

export class OverlayManager {
  private hudWin: BrowserWindow | null = null
  private coachWin: BrowserWindow | null = null
  private coachCollapsed = false
  private coachUserMoved = false
  private lastDisplayId: number | null = null

  public attachWindows(hudWin: BrowserWindow, coachWin: BrowserWindow): void {
    this.hudWin = hudWin
    this.coachWin = coachWin
    this.coachWin.on('moved', () => {
      this.coachUserMoved = true
    })
  }

  public isCoachCollapsed(): boolean {
    return this.coachCollapsed
  }

  public setCoachCollapsed(collapsed: boolean): void {
    this.coachCollapsed = collapsed
    if (!this.coachWin || this.coachWin.isDestroyed()) return
    const bounds = this.coachWin.getBounds()
    const targetHeight = collapsed ? 60 : 710
    this.coachWin.setBounds({
      x: bounds.x,
      y: bounds.y,
      width: Math.max(416, bounds.width),
      height: targetHeight
    })
  }

  public resetPositions(snapshot: TelemetrySnapshot): void {
    this.coachUserMoved = false
    this.syncWindowPlacement(snapshot, true)
  }

  public syncWindowPlacement(snapshot: TelemetrySnapshot, forceCoach = false): void {
    const display = this.resolveTargetDisplay(snapshot)
    const work = display.workArea

    if (this.hudWin && !this.hudWin.isDestroyed()) {
      const b = this.hudWin.getBounds()
      if (b.x !== work.x || b.y !== work.y || b.width !== work.width || b.height !== work.height) {
        this.hudWin.setBounds({ x: work.x, y: work.y, width: work.width, height: work.height })
      }
    }

    if (this.coachWin && !this.coachWin.isDestroyed()) {
      const displayChanged = this.lastDisplayId !== null && this.lastDisplayId !== display.id
      if (forceCoach || this.lastDisplayId === null || (displayChanged && !this.coachUserMoved)) {
        const width = 436
        const height = this.coachCollapsed ? 60 : Math.min(720, Math.max(520, work.height - 110))
        const x = work.x + work.width - width - 20
        const y = work.y + 72
        this.coachWin.setBounds({ x, y, width, height })
      }
    }

    this.lastDisplayId = display.id
  }

  private resolveTargetDisplay(snapshot: TelemetrySnapshot): Electron.Display {
    const vp = snapshot.viewport
    if (vp && vp.screenTopLeft && vp.screenBottomRight) {
      try {
        const tlDip = screen.screenToDipPoint({
          x: Math.round(vp.screenTopLeft[0]),
          y: Math.round(vp.screenTopLeft[1])
        })
        const brDip = screen.screenToDipPoint({
          x: Math.round(vp.screenBottomRight[0]),
          y: Math.round(vp.screenBottomRight[1])
        })
        const rect = {
          x: tlDip.x,
          y: tlDip.y,
          width: Math.max(120, brDip.x - tlDip.x),
          height: Math.max(120, brDip.y - tlDip.y)
        }
        return screen.getDisplayMatching(rect)
      } catch {
        // fallback below
      }
    }
    return screen.getPrimaryDisplay()
  }

  private physicalToHudLocal(
    pt: [number, number] | null | undefined,
    hudBounds: Electron.Rectangle
  ): [number, number] | null {
    if (!pt || pt.length !== 2) return null
    try {
      const dip = screen.screenToDipPoint({ x: Math.round(pt[0]), y: Math.round(pt[1]) })
      return [Math.round(dip.x - hudBounds.x), Math.round(dip.y - hudBounds.y)]
    } catch {
      return null
    }
  }

  private resolveTargetPhysicalPoint(
    spec: SpatialTargetSpec | undefined,
    snapshot: TelemetrySnapshot
  ): [number, number] | null {
    if (!spec || !snapshot.viewport) return null
    switch (spec.kind) {
      case 'origin':
        return snapshot.viewport.originScreen
      case 'xy_plane':
        return snapshot.viewport.xyPlaneScreen ?? snapshot.viewport.originScreen
      case 'xz_plane':
        return snapshot.viewport.xzPlaneScreen ?? snapshot.viewport.originScreen
      case 'yz_plane':
        return snapshot.viewport.yzPlaneScreen ?? snapshot.viewport.originScreen
      case 'active_profile': {
        const sk = snapshot.activeSketch ?? snapshot.sketches[snapshot.sketches.length - 1]
        const prof = sk?.profiles[0]
        return prof?.centerScreen ?? snapshot.viewport.originScreen
      }
      case 'latest_body_top': {
        const b = snapshot.bodies[snapshot.bodies.length - 1]
        return b?.topFaceScreen ?? b?.centerScreen ?? snapshot.viewport.originScreen
      }
      case 'latest_body_center': {
        const b = snapshot.bodies[snapshot.bodies.length - 1]
        return b?.centerScreen ?? snapshot.viewport.originScreen
      }
      case 'point3d':
        return snapshot.customAnchors['step_target'] ?? snapshot.viewport.originScreen
    }
  }

  public projectOverlayData(
    snapshot: TelemetrySnapshot,
    step: CadStep,
    stepEval: StepEvalResult,
    liveHint: AntigravityHint | null,
    currentOperationIndex = 0
  ): ProjectedOverlayData {
    const hudBounds =
      this.hudWin && !this.hudWin.isDestroyed()
        ? this.hudWin.getBounds()
        : this.resolveTargetDisplay(snapshot).workArea

    const ops = step.operations ?? []
    const safeOpIdx = ops.length > 0 ? Math.max(0, Math.min(ops.length - 1, currentOperationIndex)) : 0
    const activeOp = ops.length > 0 ? ops[safeOpIdx] : undefined

    let viewportRect: ProjectedViewportRect | null = null
    if (snapshot.connected && snapshot.viewport) {
      const tl = this.physicalToHudLocal(snapshot.viewport.screenTopLeft, hudBounds)
      const br = this.physicalToHudLocal(snapshot.viewport.screenBottomRight, hudBounds)
      if (tl && br) {
        viewportRect = {
          x: tl[0],
          y: tl[1],
          width: Math.max(100, br[0] - tl[0]),
          height: Math.max(100, br[1] - tl[1])
        }
      }
    }

    const effectiveSpatial = activeOp?.spatialTarget ?? step.spatialTarget
    const valueChip =
      activeOp && activeOp.params.length > 0
        ? activeOp.params
            .slice(0, 2)
            .map((p) => p.value)
            .filter(Boolean)
            .join(' · ')
        : step.targetValues?.[0]?.value
    const toolChip = activeOp?.tool || step.menuPath

    const markers: ProjectedMarker[] = []
    if (snapshot.connected && snapshot.viewport) {
      const stepPhysical = this.resolveTargetPhysicalPoint(effectiveSpatial, snapshot)
      const stepLocal = this.physicalToHudLocal(stepPhysical, hudBounds)
      if (stepLocal && effectiveSpatial) {
        markers.push({
          id: `step-${step.id}-${safeOpIdx}`,
          role: 'step_target',
          localX: stepLocal[0],
          localY: stepLocal[1],
          label: effectiveSpatial.label,
          sublabel: effectiveSpatial.sublabel,
          valueChip,
          toolChip,
          state:
            stepEval.status === 'completed'
              ? 'completed'
              : stepEval.status === 'warning'
                ? 'warning'
                : 'active'
        })
      }

      if (liveHint?.point3dMm) {
        const hintPhysical = snapshot.customAnchors['hint_target']
        const hintLocal = this.physicalToHudLocal(hintPhysical, hudBounds)
        if (hintLocal) {
          markers.push({
            id: `hint-${liveHint.id}`,
            role: 'hint_target',
            localX: hintLocal[0],
            localY: hintLocal[1],
            label: '목표 지점',
            sublabel: `${liveHint.point3dMm.join(', ')} mm`,
            state: liveHint.severity === 'warning' ? 'warning' : 'active'
          })
        }
      }
    }

    let toolbarHint: ProjectedToolbarHint | null = null
    const activeToolbar = liveHint?.toolbarHint ?? activeOp?.toolbarHint ?? step.toolbarHint
    if (viewportRect && activeToolbar) {
      const ratio = activeToolbar.relativeXRatio ?? DEFAULT_TOOLBAR_X[activeToolbar.zone] ?? 0.1
      toolbarHint = {
        localX: Math.round(viewportRect.x + viewportRect.width * ratio),
        localY: Math.max(20, viewportRect.y - 8),
        label: activeToolbar.label,
        zone: activeToolbar.zone,
        shortcut: activeOp?.shortcut ?? step.shortcut,
        operationMode: activeOp?.operationMode,
        toolName: activeOp?.tool
      }
    }

    return {
      hudWidth: hudBounds.width,
      hudHeight: hudBounds.height,
      viewportRect,
      markers,
      toolbarHint,
      activeOperationIndex: safeOpIdx,
      operationCount: ops.length
    }
  }
}
