import React from 'react'
import {
  AlertTriangle,
  ArrowUp,
  CheckCircle2,
  Compass,
  Crosshair,
  EyeOff,
  Info,
  Layers,
  Wrench
} from 'lucide-react'
import type { AppStatePayload } from '../../shared/types'
import { SpatialMarkers } from './SpatialMarkers'

interface HudOverlayAppProps {
  state: AppStatePayload
}

export function HudOverlayApp({ state }: HudOverlayAppProps): React.ReactElement {
  const {
    hudVisible,
    telemetry,
    stepEval,
    projected,
    liveHint,
    recipe,
    currentStepIndex,
    currentOperationIndex
  } = state
  if (!hudVisible) {
    return <div className="h-full w-full pointer-events-none bg-transparent" />
  }

  const step = recipe.steps[currentStepIndex] ?? recipe.steps[0]
  const ops = step?.operations ?? []
  const activeOp = ops.length > 0 ? ops[Math.min(ops.length - 1, currentOperationIndex)] : undefined
  const activeCmd = telemetry.activeCommand
  const showActiveCommandPill = Boolean(telemetry.connected && activeCmd && !activeCmd.isDefaultCommand)

  const vp = projected.viewportRect
  const specCardLeft = vp ? Math.max(14, vp.x + 16) : 18
  const specCardBottomOffset = liveHint ? 140 : 18
  const specCardTop = vp
    ? Math.max(88, vp.y + vp.height - (liveHint ? 340 : 250))
    : undefined

  return (
    <div className="pointer-events-none relative h-full w-full overflow-hidden bg-transparent">
      {/* Subtle Matte CAD Viewport Hairline */}
      {vp && (
        <div
          className="pointer-events-none absolute rounded-[4px] border border-white/10"
          style={{
            left: vp.x,
            top: vp.y,
            width: vp.width,
            height: vp.height
          }}
        />
      )}

      {/* 3D Projected SVG Reticles */}
      <SpatialMarkers
        markers={projected.markers}
        width={projected.hudWidth}
        height={projected.hudHeight}
      />

      {/* Expanded 3D Marker Callout Cards */}
      {projected.markers.map((m) => {
        const flipLeft = m.localX > projected.hudWidth - 310
        const flipUp = m.localY < 120
        const badgeX = flipLeft ? m.localX - 284 : m.localX + 58
        const badgeY = flipUp ? m.localY + 18 : m.localY - 70

        return (
          <div
            key={`label-${m.id}`}
            className="absolute max-w-[276px] rounded-[12px] border border-white/16 bg-[#0b0f12]/94 px-3 py-2 text-oled-foreground shadow-2xl backdrop-blur-xl"
            style={{
              left: Math.max(8, Math.min(projected.hudWidth - 286, badgeX)),
              top: Math.max(8, Math.min(projected.hudHeight - 96, badgeY))
            }}
          >
            {m.toolChip && (
              <div className="mb-1 flex items-center gap-1.5 min-w-0">
                <span className="size-1.5 shrink-0 rounded-full bg-[color:var(--signal-accent)]" />
                <span className="truncate font-mono text-[10px] font-semibold text-oled-muted">
                  {m.toolChip}
                </span>
              </div>
            )}
            <div className="flex items-center gap-1.5 min-w-0">
              <Crosshair className="size-3.5 shrink-0 text-[color:var(--signal-accent)]" strokeWidth={1.75} />
              <span className="truncate text-xs font-medium text-oled-foreground">{m.label}</span>
            </div>
            {m.sublabel && (
              <p className="mt-0.5 truncate font-mono text-[10.5px] tabular-nums text-oled-muted">
                {m.sublabel}
              </p>
            )}
            {m.valueChip && (
              <div className="mt-1.5 inline-flex max-w-full items-center rounded-[6px] border border-white/14 bg-white/[0.06] px-2 py-0.5 font-mono text-[10.5px] font-semibold tabular-nums text-oled-foreground">
                <span className="truncate">{m.valueChip}</span>
              </div>
            )}
          </div>
        )
      })}

      {/* Top Ribbon Toolbar Callout */}
      {projected.toolbarHint && (
        <div
          className="absolute flex flex-col items-center nr-float-up"
          style={{
            left: Math.max(12, Math.min(projected.hudWidth - 300, projected.toolbarHint.localX - 110)),
            top: projected.toolbarHint.localY
          }}
        >
          <div className="flex size-5 items-center justify-center rounded-full bg-[color:var(--signal-accent)] text-[#0b0e10] shadow-lg">
            <ArrowUp className="size-3.5" strokeWidth={2} />
          </div>
          <div className="mt-1 flex items-center gap-1.5 rounded-full border border-white/18 bg-[#0b0f12]/95 px-3 py-1 text-xs font-medium text-oled-foreground shadow-2xl backdrop-blur-xl">
            <span className="truncate max-w-[180px]">{projected.toolbarHint.label}</span>
            {projected.toolbarHint.operationMode && (
              <span className="shrink-0 rounded-[6px] border border-[color:var(--signal-accent)]/40 bg-[color:var(--signal-accent)]/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-oled-foreground">
                {projected.toolbarHint.operationMode}
              </span>
            )}
            {projected.toolbarHint.shortcut && (
              <span className="shrink-0 rounded-[6px] border border-white/15 bg-white/[0.07] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-oled-foreground">
                {projected.toolbarHint.shortcut}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Live Mid-Command Telemetry Pill */}
      {showActiveCommandPill && activeCmd && (
        <div className="absolute inset-x-0 top-4 mx-auto flex w-fit max-w-[640px] items-center gap-2 rounded-full border border-white/18 bg-[#0b0f12]/94 px-4 py-2 text-xs text-oled-foreground shadow-2xl backdrop-blur-xl nr-float-up">
          {stepEval.status === 'warning' ? (
            <AlertTriangle className="size-4 shrink-0 text-[color:var(--signal-warn)]" strokeWidth={1.75} />
          ) : stepEval.status === 'completed' ? (
            <CheckCircle2 className="size-4 shrink-0 text-[color:var(--signal-ok)]" strokeWidth={1.75} />
          ) : (
            <span className="size-2 shrink-0 rounded-full bg-[color:var(--signal-accent)]" />
          )}
          <span className="font-medium shrink-0">{activeCmd.commandName}</span>
          <span className="text-oled-muted">·</span>
          <span className="truncate text-oled-muted">
            {stepEval.warningMessage || stepEval.headline}
          </span>
          {activeOp?.operationMode && (
            <span className="shrink-0 rounded-[6px] border border-[color:var(--signal-accent)]/40 bg-[color:var(--signal-accent)]/14 px-2 py-0.5 font-mono text-[10px] font-semibold text-oled-foreground">
              {activeOp.operationMode}
            </span>
          )}
          {(activeOp?.params[0] || step?.targetValues?.[0]) && (
            <span className="shrink-0 rounded-[6px] border border-white/14 bg-white/[0.06] px-2 py-0.5 font-mono text-[10.5px] tabular-nums text-oled-foreground">
              {activeOp?.params[0]?.value ?? step?.targetValues?.[0]?.value}
            </span>
          )}
        </div>
      )}

      {/* Viewport Bottom-Left Live Operation Spec Card */}
      {step && (activeOp || (step.targetValues && step.targetValues.length > 0)) && (
        <div
          className="absolute w-[346px] rounded-[14px] border border-white/16 bg-[#0b0f12]/92 p-3 text-oled-foreground shadow-2xl backdrop-blur-xl space-y-2"
          style={
            specCardTop !== undefined
              ? { left: specCardLeft, top: Math.min(projected.hudHeight - 230, specCardTop) }
              : { left: specCardLeft, bottom: specCardBottomOffset }
          }
        >
          <div className="flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="inline-flex shrink-0 items-center rounded-[5px] border border-[color:var(--signal-accent)]/45 bg-[color:var(--signal-accent)]/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-oled-foreground">
                {String(currentStepIndex + 1).padStart(2, '0')}
                {ops.length > 0 ? ` · ${currentOperationIndex + 1}/${ops.length}` : ''}
              </span>
              <span className="truncate text-xs font-medium text-oled-foreground">
                {activeOp ? activeOp.title : step.title}
              </span>
            </div>
            {ops.length > 1 && (
              <span className="shrink-0 font-mono text-[10px] text-oled-muted">Alt+↑/↓</span>
            )}
          </div>

          {step.visibilityPrep && (
            <div className="flex items-start gap-1.5 rounded-[8px] border border-[color:var(--signal-warn)]/35 bg-[color:var(--signal-warn)]/12 px-2 py-1.5 text-[10.5px] text-oled-foreground">
              <EyeOff className="mt-0.5 size-3.5 shrink-0 text-[color:var(--signal-warn)]" strokeWidth={1.75} />
              <div className="min-w-0 leading-snug">
                {step.visibilityPrep.hide && step.visibilityPrep.hide.length > 0 && (
                  <span className="font-medium">
                    눈 끄기: {step.visibilityPrep.hide.join(', ')}
                  </span>
                )}
                {step.visibilityPrep.show && step.visibilityPrep.show.length > 0 && (
                  <span className="ml-1.5 text-oled-muted">
                    (켜기: {step.visibilityPrep.show.join(', ')})
                  </span>
                )}
              </div>
            </div>
          )}

          {activeOp ? (
            <>
              <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
                <span className="inline-flex items-center gap-1 rounded-[6px] border border-white/14 bg-white/[0.06] px-2 py-0.5 font-medium text-oled-foreground">
                  <Compass className="size-3 shrink-0 text-[color:var(--signal-accent)]" strokeWidth={1.75} />
                  <span>{activeOp.tool}</span>
                </span>
                {activeOp.operationMode && (
                  <span className="rounded-[6px] border border-[color:var(--signal-accent)]/40 bg-[color:var(--signal-accent)]/14 px-2 py-0.5 font-mono text-[10px] font-semibold text-oled-foreground">
                    {activeOp.operationMode}
                  </span>
                )}
                {activeOp.shortcut && (
                  <span className="rounded-[6px] border border-white/14 bg-white/[0.05] px-1.5 py-0.5 font-mono text-[10px] text-oled-muted">
                    {activeOp.shortcut}
                  </span>
                )}
              </div>

              <div className="flex items-start gap-1.5 text-[11px] text-oled-muted">
                <Layers className="mt-0.5 size-3.5 shrink-0 text-oled-muted" strokeWidth={1.75} />
                <span className="leading-snug text-oled-foreground/90">{activeOp.planeOrFace}</span>
              </div>

              {activeOp.params.length > 0 && (
                <div className="space-y-1 rounded-[8px] border border-white/10 bg-black/35 p-2">
                  {activeOp.params.map((p) => (
                    <div
                      key={`${p.label}-${p.value}`}
                      className="flex items-baseline justify-between gap-2 text-[11px]"
                    >
                      <span className="shrink-0 text-oled-muted">{p.label}</span>
                      <span
                        className={`text-right font-mono tabular-nums break-words ${
                          p.emphasis === 'warn'
                            ? 'font-semibold text-[color:var(--signal-warn)]'
                            : 'font-semibold text-oled-foreground'
                        }`}
                      >
                        {p.value}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {(activeOp.caution || activeOp.hardwareRef) && (
                <div className="flex items-start gap-1.5 text-[10.5px] leading-snug text-oled-muted">
                  {activeOp.caution ? (
                    <AlertTriangle className="mt-0.5 size-3 shrink-0 text-[color:var(--signal-warn)]" strokeWidth={1.75} />
                  ) : (
                    <Wrench className="mt-0.5 size-3 shrink-0 text-oled-muted" strokeWidth={1.75} />
                  )}
                  <span>{activeOp.caution ?? `실물 부품: ${activeOp.hardwareRef}`}</span>
                </div>
              )}
            </>
          ) : (
            <div className="space-y-1 rounded-[8px] border border-white/10 bg-black/35 p-2">
              {step.targetValues?.map((tv) => (
                <div key={tv.label} className="flex items-baseline justify-between gap-2 text-[11px]">
                  <span className="shrink-0 text-oled-muted">{tv.label}</span>
                  <span className="text-right font-mono font-semibold tabular-nums text-oled-foreground">
                    {tv.value}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Coaching Hint Banner */}
      {liveHint && (
        <div className="absolute bottom-6 left-6 max-w-[440px] rounded-[16px] border border-white/16 bg-[#0d1114]/94 p-3.5 text-oled-foreground shadow-2xl backdrop-blur-xl nr-float-up">
          <div className="flex items-center gap-2">
            <Info className="size-4 shrink-0 text-oled-muted" strokeWidth={1.75} />
            <span className="text-xs font-medium text-oled-muted">실시간 코칭 안내</span>
          </div>
          <p className="mt-1.5 text-[13px] leading-relaxed text-oled-foreground">
            {liveHint.message}
          </p>
        </div>
      )}
    </div>
  )
}
