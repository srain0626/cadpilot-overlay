import React from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import * as ScrollArea from '@radix-ui/react-scroll-area'
import { Check, Layers, X } from 'lucide-react'
import type { AppStatePayload } from '../../shared/types'

interface PartCatalogSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  state: AppStatePayload
}

export function PartCatalogSheet({
  open,
  onOpenChange,
  state
}: PartCatalogSheetProps): React.ReactElement {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50 backdrop-blur-[3px]" />
        <Dialog.Content className="fixed inset-x-3 top-12 bottom-12 z-50 mx-auto flex flex-col rounded-[16px] border border-border bg-popover text-popover-foreground shadow-2xl nr-float-up overflow-hidden">
          <Dialog.Description className="sr-only">
            현재 파트의 전체 단계를 이동하거나 다른 제작 가이드를 불러옵니다.
          </Dialog.Description>

          {/* Modal Header */}
          <div className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-border px-4">
            <div className="flex items-center gap-2 min-w-0">
              <Layers className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
              <Dialog.Title className="font-display text-[14px] font-normal tracking-[-0.02em] truncate">
                파트 선택 · 전체 목차
              </Dialog.Title>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                className="rounded-[6px] p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
              >
                <X className="size-4" strokeWidth={1.75} />
              </button>
            </Dialog.Close>
          </div>

          {/* Scrollable Body */}
          <ScrollArea.Root className="flex-1 min-h-0 overflow-hidden">
            <ScrollArea.Viewport className="h-full w-full [&>div]:!block [&>div]:w-full [&>div]:min-w-0 p-3.5">
              <div className="space-y-4">
                <div className="rounded-[10px] border border-border bg-card px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">
                  Antigravity에서 원하는 파트를 요청하면 이 창(
                  <span className="font-mono tabular-nums">:{state.bridgeStatus.port}</span>)으로 새 가이드가 전송됩니다.
                </div>

                {/* Current Recipe Step List */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 px-0.5">
                    <span className="text-[11px] font-medium text-muted-foreground">
                      현재 단계 목차 ({state.recipe.steps.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        void window.cadpilot.resetProgress()
                        onOpenChange(false)
                      }}
                      className="rounded-[6px] border border-border bg-secondary px-2 py-0.5 text-[10px] font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
                    >
                      진행 초기화
                    </button>
                  </div>

                  <div className="space-y-1">
                    {state.recipe.steps.map((s, idx) => {
                      const isActive = idx === state.currentStepIndex
                      const isDone = state.completedStepIds.includes(s.id)
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => {
                            void window.cadpilot.setStep(idx)
                            onOpenChange(false)
                          }}
                          className={`w-full min-w-0 overflow-hidden flex items-center justify-between gap-2 rounded-[10px] border px-3 py-2 text-left text-xs ${
                            isActive
                              ? 'border-foreground/30 bg-accent text-foreground'
                              : 'border-border/70 bg-card text-muted-foreground hover:bg-secondary hover:text-foreground'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <span className="w-5 shrink-0 font-mono text-[10.5px] tabular-nums text-muted-foreground">
                              {String(idx + 1).padStart(2, '0')}
                            </span>
                            <span className="truncate font-medium">{s.title}</span>
                          </div>
                          {isDone && (
                            <Check
                              className="size-3.5 shrink-0 text-[color:var(--signal-ok)]"
                              strokeWidth={1.75}
                            />
                          )}
                        </button>
                      )
                    })}
                  </div>
                </div>

                {/* Saved & Built-in Recipes */}
                <div className="space-y-1.5">
                  <div className="px-0.5 text-[11px] font-medium text-muted-foreground">
                    파트 목록 ({state.recentRecipes.length})
                  </div>
                  <div className="space-y-1">
                    {state.recentRecipes.map((r) => {
                      const active = r.id === state.recipe.id
                      return (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => {
                            void window.cadpilot.selectPreset(r.id)
                            onOpenChange(false)
                          }}
                          className={`w-full min-w-0 overflow-hidden flex items-center justify-between gap-2 rounded-[10px] border px-3 py-2 text-left text-xs ${
                            active
                              ? 'border-foreground/30 bg-accent text-foreground'
                              : 'border-border/70 bg-card text-foreground hover:bg-secondary'
                          }`}
                        >
                          <span className="truncate font-medium min-w-0 flex-1">{r.title}</span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {r.buildMode && (
                              <span className="rounded-[6px] border border-border bg-secondary px-1.5 py-0.5 text-[10px] text-muted-foreground">
                                {r.buildMode === 'production' ? '실전' : '시안'}
                              </span>
                            )}
                            <span className="font-mono text-[10.5px] tabular-nums text-muted-foreground">
                              {r.stepCount}단계
                            </span>
                          </div>
                        </button>
                      )
                    })}
                  </div>
                </div>
              </div>
            </ScrollArea.Viewport>
            <ScrollArea.Scrollbar
              orientation="vertical"
              className="flex w-1.5 touch-none select-none p-0.5"
            >
              <ScrollArea.Thumb className="relative flex-1 rounded-full bg-muted-foreground/30" />
            </ScrollArea.Scrollbar>
          </ScrollArea.Root>

          {/* Modal Footer */}
          <div className="flex shrink-0 items-center justify-between border-t border-border px-4 py-2.5">
            <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
              완료 {state.completedStepIds.length} / {state.recipe.steps.length}
            </span>
            <Dialog.Close asChild>
              <button
                type="button"
                className="inline-flex h-8 items-center justify-center rounded-[8px] border border-border bg-secondary px-3.5 text-xs font-medium text-foreground hover:bg-accent"
              >
                닫기
              </button>
            </Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
