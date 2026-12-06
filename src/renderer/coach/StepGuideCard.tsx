import React from 'react'
import {
  AlertTriangle,
  Check,
  ChevronLeft,
  ChevronRight,
  Cog,
  Compass,
  Eye,
  EyeOff,
  Info,
  Layers,
  MousePointerClick,
  ShieldCheck,
  Wrench,
  X
} from 'lucide-react'
import * as ScrollArea from '@radix-ui/react-scroll-area'
import type { AppStatePayload } from '../../shared/types'
import { HelpHint } from '../components/ui/HelpHint'

interface StepGuideCardProps {
  state: AppStatePayload
  onOpenCycloid: () => void
  onOpenCatalog: () => void
  onOpenBom: () => void
}

function queueOpacityClass(relIdx: number): string {
  if (relIdx === 0) return 'opacity-65'
  if (relIdx === 1) return 'opacity-45'
  if (relIdx === 2) return 'opacity-32'
  return 'opacity-22'
}

export function StepGuideCard({
  state,
  onOpenCycloid,
  onOpenCatalog,
  onOpenBom
}: StepGuideCardProps): React.ReactElement {
  const {
    recipe,
    currentStepIndex,
    currentOperationIndex,
    completedStepIds,
    stepEval,
    telemetry,
    liveHint
  } = state
  const step = recipe.steps[currentStepIndex] ?? recipe.steps[0]
  const ops = step.operations ?? []
  const safeOpIdx = ops.length > 0 ? Math.max(0, Math.min(ops.length - 1, currentOperationIndex)) : 0
  const isManualDone = completedStepIds.includes(step.id)
  const isDone = isManualDone || stepEval.status === 'completed'
  const isCycloidStep =
    step.id.includes('cycloid') ||
    step.id.includes('disc-curve') ||
    (step.verify.kind === 'sketch_profile' && Boolean(step.verify.minSplines))
  const hasBom = (recipe.hardwareSpecs?.length ?? 0) > 0

  const helpCopy =
    step.tips && step.tips.length > 0
      ? `${step.conceptWhy}\n\n팁: ${step.tips.join(' ')}`
      : step.conceptWhy

  const activeWarning =
    stepEval.warningMessage ||
    (telemetry.telemetryMode === 'degraded' ? telemetry.geometryWarning : undefined)

  const upcomingSteps = recipe.steps.slice(currentStepIndex + 1)

  return (
    <ScrollArea.Root className="flex-1 min-h-0 overflow-hidden">
      <ScrollArea.Viewport className="h-full w-full [&>div]:!block [&>div]:w-full [&>div]:min-w-0 px-3.5 py-3">
        <div className="space-y-3 pb-1">
          {/* Manual Browse Sync Bar */}
          {state.manualBrowseMode && state.detectedStepIndex !== currentStepIndex && (
            <div className="flex items-center justify-between gap-2 rounded-[10px] border border-border bg-secondary px-3 py-2 text-xs text-foreground nr-float-up min-w-0 overflow-hidden">
              <span className="truncate text-muted-foreground">
                수동 탐색 · 모델 {state.detectedStepIndex + 1}단계 감지
              </span>
              <button
                type="button"
                onClick={() => void window.cadpilot.syncToDetectedStep()}
                className="shrink-0 rounded-[6px] border border-border bg-card px-2 py-0.5 text-[11px] font-medium text-foreground hover:bg-accent"
              >
                현재 단계로 동기화
              </button>
            </div>
          )}

          {/* Concise Coaching Note */}
          {liveHint && (
            <div className="rounded-[12px] border border-border bg-secondary px-3 py-2.5 text-xs nr-float-up">
              <div className="flex items-center justify-between gap-2 min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Info className="size-3.5 shrink-0 text-muted-foreground" strokeWidth={1.75} />
                  <span className="truncate font-medium text-foreground">실시간 코칭 안내</span>
                </div>
                <button
                  type="button"
                  onClick={() => void window.cadpilot.clearHint()}
                  className="rounded-[6px] p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                >
                  <X className="size-3.5" strokeWidth={1.75} />
                </button>
              </div>
              <p className="mt-1 leading-relaxed text-muted-foreground">{liveHint.message}</p>
            </div>
          )}

          {/* NOW PLAYING: Active Step Card */}
          <section className="nr-obsidian-stage rounded-[16px] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="inline-flex shrink-0 items-center rounded-[6px] border border-oled-border bg-oled-elevated px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-oled-foreground">
                  {String(currentStepIndex + 1).padStart(2, '0')} /{' '}
                  {String(recipe.steps.length).padStart(2, '0')}
                </span>

                {recipe.buildMode === 'production' && (
                  <button
                    type="button"
                    disabled={!hasBom}
                    onClick={hasBom ? onOpenBom : undefined}
                    className="inline-flex shrink-0 items-center rounded-[6px] border border-oled-border bg-white/[0.04] px-1.5 py-0.5 text-[10px] font-medium text-oled-muted hover:text-oled-foreground disabled:cursor-default"
                  >
                    {hasBom ? '실전 규격' : '실전'}
                  </button>
                )}

                {recipe.buildMode === 'concept' && (
                  <span className="inline-flex shrink-0 items-center rounded-[6px] border border-oled-border bg-white/[0.04] px-1.5 py-0.5 text-[10px] text-oled-muted">
                    시안
                  </span>
                )}

                <HelpHint text={helpCopy} side="bottom" />
              </div>

              <button
                type="button"
                onClick={() => void window.cadpilot.markStepDone(!isManualDone)}
                className={`inline-flex shrink-0 items-center gap-1 rounded-[6px] border px-2 py-0.5 text-[11px] font-medium ${
                  isDone
                    ? 'border-[color:var(--signal-ok)]/50 bg-[color:var(--signal-ok)]/14 text-[color:var(--signal-ok)]'
                    : 'border-oled-border bg-white/[0.04] text-oled-muted hover:text-oled-foreground'
                }`}
              >
                <Check className="size-3" strokeWidth={1.75} />
                <span>{isDone ? '완료됨' : '완료'}</span>
              </button>
            </div>

            {/* Step Title + Single Imperative Sentence */}
            <div>
              <h2 className="font-display text-[15px] font-normal tracking-[-0.02em] leading-snug text-oled-foreground">
                {step.title}
              </h2>
              <p className="mt-1 text-[13px] leading-relaxed text-oled-foreground/88">
                {step.actionKorean}
              </p>
            </div>

            {/* Visibility Prep Banner */}
            {step.visibilityPrep && (
              <div className="rounded-[10px] border border-[color:var(--signal-warn)]/35 bg-[color:var(--signal-warn)]/10 px-2.5 py-2 text-[11px] space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  {step.visibilityPrep.show && step.visibilityPrep.show.length > 0 && (
                    <span className="inline-flex items-center gap-1 font-medium text-[color:var(--signal-ok)]">
                      <Eye className="size-3.5 shrink-0" strokeWidth={1.75} />
                      <span>켜기: {step.visibilityPrep.show.join(', ')}</span>
                    </span>
                  )}
                  {step.visibilityPrep.hide && step.visibilityPrep.hide.length > 0 && (
                    <span className="inline-flex items-center gap-1 font-medium text-[color:var(--signal-warn)]">
                      <EyeOff className="size-3.5 shrink-0" strokeWidth={1.75} />
                      <span>끄기: {step.visibilityPrep.hide.join(', ')}</span>
                    </span>
                  )}
                </div>
                <p className="leading-snug text-oled-muted">{step.visibilityPrep.reason}</p>
              </div>
            )}

            {/* Micro-Operations Breakdown (or fallback to targetValues) */}
            {ops.length > 0 ? (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="nr-whisper text-oled-muted">
                    세부 작업 순서 ({safeOpIdx + 1}/{ops.length})
                  </span>
                  {ops.length > 1 && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={safeOpIdx <= 0}
                        onClick={() => void window.cadpilot.prevOperation()}
                        className="inline-flex size-5 items-center justify-center rounded-[5px] border border-oled-border bg-white/[0.04] text-oled-muted hover:text-oled-foreground disabled:opacity-35"
                      >
                        <ChevronLeft className="size-3" strokeWidth={1.75} />
                      </button>
                      <button
                        type="button"
                        disabled={safeOpIdx >= ops.length - 1}
                        onClick={() => void window.cadpilot.nextOperation()}
                        className="inline-flex size-5 items-center justify-center rounded-[5px] border border-oled-border bg-white/[0.04] text-oled-muted hover:text-oled-foreground disabled:opacity-35"
                      >
                        <ChevronRight className="size-3" strokeWidth={1.75} />
                      </button>
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  {ops.map((op, opIdx) => {
                    const isActive = opIdx === safeOpIdx
                    if (!isActive) {
                      return (
                        <button
                          key={op.id}
                          type="button"
                          onClick={() => void window.cadpilot.setOperation(opIdx)}
                          className="flex w-full items-center justify-between gap-2 rounded-[9px] border border-oled-border/70 bg-white/[0.025] px-2.5 py-1.5 text-left text-xs hover:bg-white/[0.06] min-w-0 overflow-hidden"
                        >
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <span className="shrink-0 font-mono text-[10.5px] tabular-nums text-oled-muted">
                              {String(opIdx + 1).padStart(2, '0')}
                            </span>
                            <span className="truncate font-medium text-oled-foreground/85">
                              {op.title}
                            </span>
                          </div>
                          <span className="shrink-0 font-mono text-[10px] text-oled-muted">
                            {op.tool}
                          </span>
                        </button>
                      )
                    }

                    return (
                      <div
                        key={op.id}
                        className="rounded-[12px] border border-[color:var(--signal-accent)]/40 bg-oled-elevated p-2.5 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2 min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="inline-flex size-5 shrink-0 items-center justify-center rounded-[5px] bg-[color:var(--signal-accent)] font-mono text-[10.5px] font-semibold tabular-nums text-[#0b0e10]">
                              {String(opIdx + 1).padStart(2, '0')}
                            </span>
                            <span className="text-[12.5px] font-semibold text-oled-foreground leading-snug">
                              {op.title}
                            </span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {op.operationMode && (
                              <span className="rounded-[5px] border border-[color:var(--signal-accent)]/40 bg-[color:var(--signal-accent)]/14 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-oled-foreground">
                                {op.operationMode}
                              </span>
                            )}
                            {op.shortcut && (
                              <span className="rounded-[5px] border border-oled-border bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-oled-foreground">
                                {op.shortcut}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Menu Path */}
                        <div className="flex items-start gap-1.5 rounded-[7px] border border-oled-border bg-white/[0.03] px-2 py-1 text-[11px] text-oled-muted">
                          <Compass className="mt-0.5 size-3 shrink-0 text-[color:var(--signal-accent)]" strokeWidth={1.75} />
                          <span className="leading-snug break-words text-oled-foreground/90">
                            {op.toolPath}
                          </span>
                        </div>

                        {/* Plane / Target Face */}
                        <div className="flex items-start gap-1.5 px-0.5 text-[11px]">
                          <Layers className="mt-0.5 size-3.5 shrink-0 text-oled-muted" strokeWidth={1.75} />
                          <span className="leading-snug text-oled-foreground/90">{op.planeOrFace}</span>
                        </div>

                        {/* Parameter Table */}
                        {op.params.length > 0 && (
                          <div className="space-y-1 rounded-[8px] border border-oled-border bg-oled/75 px-2.5 py-2">
                            {op.params.map((p) => (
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

                        {op.selectionNote && (
                          <div className="flex items-start gap-1.5 text-[11px] text-oled-muted">
                            <MousePointerClick className="mt-0.5 size-3.5 shrink-0 text-oled-muted" strokeWidth={1.75} />
                            <span className="leading-snug">{op.selectionNote}</span>
                          </div>
                        )}

                        {op.hardwareRef && (
                          <div className="flex items-start gap-1.5 text-[11px] text-oled-muted">
                            <Wrench className="mt-0.5 size-3.5 shrink-0 text-oled-muted" strokeWidth={1.75} />
                            <span className="leading-snug">실물 결합 부품: {op.hardwareRef}</span>
                          </div>
                        )}

                        {op.caution && (
                          <div className="flex items-start gap-1.5 rounded-[7px] border border-[color:var(--signal-warn)]/35 bg-[color:var(--signal-warn)]/10 px-2 py-1.5 text-[11px] text-[color:var(--signal-warn)]">
                            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" strokeWidth={1.75} />
                            <span className="leading-snug">{op.caution}</span>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            ) : (
              <>
                {step.targetValues && step.targetValues.length > 0 && (
                  <div className="space-y-1.5">
                    {step.targetValues.map((tv) => (
                      <div
                        key={tv.label}
                        className="flex items-baseline justify-between gap-2 rounded-[8px] border border-oled-border bg-oled-elevated px-2.5 py-1.5 min-w-0"
                      >
                        <span className="text-[11px] text-oled-muted shrink-0">{tv.label}</span>
                        <span className="text-right font-mono text-[11.5px] font-semibold tabular-nums text-oled-foreground break-words">
                          {tv.value}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex items-center justify-between gap-1.5 min-w-0">
                  <span className="inline-flex items-center gap-1.5 rounded-[6px] border border-oled-border bg-white/[0.03] px-2 py-1 text-[11px] text-oled-muted min-w-0 overflow-hidden">
                    <Compass className="size-3 shrink-0 text-oled-muted" strokeWidth={1.75} />
                    <span className="truncate">{step.menuPath}</span>
                  </span>
                  {step.shortcut && (
                    <span className="shrink-0 rounded-[6px] border border-oled-border bg-oled-elevated px-2 py-1 font-mono text-[10px] font-semibold text-oled-foreground">
                      {step.shortcut}
                    </span>
                  )}
                </div>
              </>
            )}

            {/* Self-check Verification Note */}
            {step.verifyCheckNote && (
              <div className="flex items-start gap-1.5 rounded-[8px] border border-oled-border bg-white/[0.03] px-2.5 py-1.5 text-[11px] text-oled-muted">
                <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-[color:var(--signal-ok)]" strokeWidth={1.75} />
                <span className="leading-snug">{step.verifyCheckNote}</span>
              </div>
            )}

            {/* Contextual Tool Button (Cycloid Curve Step Only) */}
            {isCycloidStep && (
              <button
                type="button"
                onClick={onOpenCycloid}
                className="flex h-8 w-full items-center justify-center gap-1.5 rounded-[8px] bg-oled-foreground px-3 text-xs font-medium text-oled hover:opacity-90"
              >
                <Cog className="size-3.5 shrink-0" strokeWidth={1.75} />
                <span>사이클로이드 곡선 생성기 열기</span>
              </button>
            )}

            {/* Quiet 1-Line Live Status / Guardrail Footer */}
            <div className="border-t border-oled-border pt-2.5">
              {activeWarning ? (
                <div className="flex items-start gap-1.5 text-[11px] text-[color:var(--signal-warn)]">
                  <AlertTriangle className="mt-0.5 size-3.5 shrink-0" strokeWidth={1.75} />
                  <span className="leading-snug">{activeWarning}</span>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2 text-[11px] min-w-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className={`size-1.5 shrink-0 rounded-full ${
                        stepEval.status === 'completed'
                          ? 'bg-[color:var(--signal-ok)]'
                          : 'bg-oled-muted/55'
                      }`}
                    />
                    <span className="truncate text-oled-muted">
                      {stepEval.status === 'completed'
                        ? '조건 충족 · 다음 단계로 이동하세요'
                        : stepEval.headline}
                    </span>
                  </div>
                  <span className="shrink-0 font-mono text-[10px] tabular-nums text-oled-muted">
                    {stepEval.progressPct}%
                  </span>
                </div>
              )}
            </div>
          </section>

          {/* UP NEXT: Music Playlist Queue */}
          <section className="space-y-1 pt-0.5">
            <div className="flex items-center justify-between gap-2 px-1">
              <span className="text-[11px] font-medium text-muted-foreground">다음 단계</span>
              <button
                type="button"
                onClick={onOpenCatalog}
                className="rounded-[6px] px-1.5 py-0.5 text-[11px] text-muted-foreground hover:bg-secondary hover:text-foreground"
              >
                전체 목차 ({recipe.steps.length})
              </button>
            </div>

            {upcomingSteps.length > 0 ? (
              <div className="space-y-0.5">
                {upcomingSteps.map((nextStep, relIdx) => {
                  const nextDone = completedStepIds.includes(nextStep.id)
                  return (
                    <button
                      key={nextStep.id}
                      type="button"
                      onClick={() => void window.cadpilot.setStep(nextStep.index)}
                      className={`w-full min-w-0 overflow-hidden flex items-center justify-between gap-2.5 rounded-[10px] px-3 py-2 text-left text-xs hover:opacity-95 hover:bg-secondary/75 ${queueOpacityClass(
                        relIdx
                      )}`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <span className="w-5 shrink-0 font-mono text-[11px] tabular-nums text-muted-foreground">
                          {String(nextStep.index + 1).padStart(2, '0')}
                        </span>
                        <span className="truncate font-medium text-foreground">
                          {nextStep.title}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {nextDone ? (
                          <Check
                            className="size-3.5 text-[color:var(--signal-ok)]"
                            strokeWidth={1.75}
                          />
                        ) : nextStep.operations && nextStep.operations.length > 1 ? (
                          <span className="font-mono text-[10px] text-muted-foreground">
                            {nextStep.operations.length}작업
                          </span>
                        ) : nextStep.shortcut ? (
                          <span className="font-mono text-[10px] text-muted-foreground">
                            {nextStep.shortcut}
                          </span>
                        ) : null}
                      </div>
                    </button>
                  )
                })}
              </div>
            ) : (
              <div className="rounded-[10px] border border-border/60 px-3 py-2.5 text-center text-xs text-muted-foreground">
                마지막 단계입니다 · 완성 상태를 확인하세요
              </div>
            )}
          </section>
        </div>
      </ScrollArea.Viewport>
      <ScrollArea.Scrollbar
        orientation="vertical"
        className="flex w-1.5 touch-none select-none p-0.5"
      >
        <ScrollArea.Thumb className="relative flex-1 rounded-full bg-muted-foreground/30" />
      </ScrollArea.Scrollbar>
    </ScrollArea.Root>
  )
}
