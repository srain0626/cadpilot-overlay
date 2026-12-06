import React, { useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import * as Popover from '@radix-ui/react-popover'
import * as ScrollArea from '@radix-ui/react-scroll-area'
import * as Switch from '@radix-ui/react-switch'
import {
  Cog,
  Eye,
  EyeOff,
  Layers,
  Maximize2,
  MessageSquareShare,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Wrench,
  X
} from 'lucide-react'
import type { AppStatePayload } from '../../shared/types'

interface CoachToolsPopoverProps {
  state: AppStatePayload
  onOpenCycloid: () => void
  onOpenCatalog: () => void
  onOpenBom: () => void
}

export function CoachToolsPopover({
  state,
  onOpenCycloid,
  onOpenCatalog,
  onOpenBom
}: CoachToolsPopoverProps): React.ReactElement {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const hasBom = (state.recipe.hardwareSpecs?.length ?? 0) > 0

  const runAction = async (fn: () => Promise<unknown>, closeAfter = false) => {
    setBusy(true)
    try {
      await fn()
      if (closeAfter) setOpen(false)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          type="button"
          data-active={open}
          className="nr-liquid-btn inline-flex h-8 items-center gap-1.5 px-3 text-xs font-medium"
        >
          <SlidersHorizontal className="size-3.5" strokeWidth={1.75} />
          <span>도구</span>
        </button>
      </Popover.Trigger>

      <Popover.Portal>
        <Popover.Content
          side="top"
          align="center"
          sideOffset={10}
          className="z-50 w-[272px] rounded-[16px] border border-border bg-popover p-2.5 text-popover-foreground shadow-2xl nr-popover-anim space-y-2"
        >
          <div className="flex items-center justify-between px-1">
            <span className="text-[11px] font-medium text-muted-foreground">작업 보조 도구</span>
            <span className="font-mono text-[10px] text-muted-foreground">Alt+←/→ 단계 · ↑/↓ 작업</span>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              disabled={busy || !state.telemetry.connected}
              onClick={() => void runAction(() => window.cadpilot.toggleGhost())}
              className={`flex items-center gap-1.5 rounded-[10px] border px-2.5 py-2 text-xs font-medium min-w-0 overflow-hidden ${
                state.ghostActive
                  ? 'border-foreground/30 bg-accent text-foreground'
                  : 'border-border bg-secondary/60 text-foreground hover:bg-accent disabled:opacity-40'
              }`}
            >
              {state.ghostActive ? (
                <EyeOff className="size-3.5 shrink-0" strokeWidth={1.75} />
              ) : (
                <Eye className="size-3.5 shrink-0" strokeWidth={1.75} />
              )}
              <span className="truncate">{state.ghostActive ? '실루엣 끄기' : '목표 실루엣'}</span>
            </button>

            <button
              type="button"
              disabled={busy || !state.telemetry.connected}
              onClick={() => void runAction(() => window.cadpilot.undo())}
              className="flex items-center gap-1.5 rounded-[10px] border border-border bg-secondary/60 px-2.5 py-2 text-xs font-medium text-foreground hover:bg-accent disabled:opacity-40 min-w-0 overflow-hidden"
            >
              <RotateCcw className="size-3.5 shrink-0" strokeWidth={1.75} />
              <span className="truncate">되돌리기</span>
            </button>

            <button
              type="button"
              disabled={busy || !state.telemetry.connected}
              onClick={() => void runAction(() => window.cadpilot.fitCamera(), true)}
              className="flex items-center gap-1.5 rounded-[10px] border border-border bg-secondary/60 px-2.5 py-2 text-xs font-medium text-foreground hover:bg-accent disabled:opacity-40 min-w-0 overflow-hidden"
            >
              <Maximize2 className="size-3.5 shrink-0" strokeWidth={1.75} />
              <span className="truncate">화면 맞춤</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setOpen(false)
                onOpenCycloid()
              }}
              className="flex items-center gap-1.5 rounded-[10px] border border-border bg-secondary/60 px-2.5 py-2 text-xs font-medium text-foreground hover:bg-accent min-w-0 overflow-hidden"
            >
              <Cog className="size-3.5 shrink-0" strokeWidth={1.75} />
              <span className="truncate">곡선 생성기</span>
            </button>
          </div>

          <div className="space-y-1 border-t border-border pt-2">
            <div className="flex items-center justify-between gap-2 rounded-[8px] px-2 py-1.5 text-xs">
              <span className="truncate text-foreground">3D HUD 마커 표시</span>
              <Switch.Root
                checked={state.hudVisible}
                onCheckedChange={(v) => void window.cadpilot.setHudVisible(v)}
                className="relative h-5 w-9 shrink-0 rounded-full bg-muted data-[state=checked]:bg-primary transition-colors"
              >
                <Switch.Thumb className="block size-4 translate-x-0.5 rounded-full bg-primary-foreground shadow transition-transform data-[state=checked]:translate-x-[18px]" />
              </Switch.Root>
            </div>

            <div className="flex items-center justify-between gap-2 rounded-[8px] px-2 py-1.5 text-xs">
              <span className="truncate text-foreground">단계 자동 이동</span>
              <Switch.Root
                checked={state.autoAdvance}
                onCheckedChange={(v) => void window.cadpilot.setAutoAdvance(v)}
                className="relative h-5 w-9 shrink-0 rounded-full bg-muted data-[state=checked]:bg-primary transition-colors"
              >
                <Switch.Thumb className="block size-4 translate-x-0.5 rounded-full bg-primary-foreground shadow transition-transform data-[state=checked]:translate-x-[18px]" />
              </Switch.Root>
            </div>
          </div>

          <div className="space-y-1 border-t border-border pt-2">
            {hasBom && (
              <button
                type="button"
                onClick={() => {
                  setOpen(false)
                  onOpenBom()
                }}
                className="flex w-full items-center justify-between gap-2 rounded-[8px] px-2 py-1.5 text-xs text-foreground hover:bg-secondary min-w-0 overflow-hidden"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <Wrench className="size-3.5 shrink-0 text-muted-foreground" strokeWidth={1.75} />
                  <span className="truncate">체결 부품 · 공차 명세</span>
                </div>
                <span className="shrink-0 font-mono text-[10px] tabular-nums text-muted-foreground">
                  {state.recipe.hardwareSpecs?.length}종
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setOpen(false)
                onOpenCatalog()
              }}
              className="flex w-full items-center justify-between gap-2 rounded-[8px] px-2 py-1.5 text-xs text-foreground hover:bg-secondary min-w-0 overflow-hidden"
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <Layers className="size-3.5 shrink-0 text-muted-foreground" strokeWidth={1.75} />
                <span className="truncate">파트 선택 · 전체 목차</span>
              </div>
              <span className="shrink-0 font-mono text-[10px] tabular-nums text-muted-foreground">
                {state.recipe.steps.length}단계
              </span>
            </button>

            <div className="flex items-center justify-between gap-1 pt-1 px-1 text-[11px] text-muted-foreground">
              <button
                type="button"
                disabled={busy}
                onClick={() => void runAction(() => window.cadpilot.refreshTelemetry())}
                className="inline-flex items-center gap-1 rounded-[6px] px-1.5 py-1 hover:bg-secondary hover:text-foreground disabled:opacity-40"
              >
                <RefreshCw className={`size-3 ${busy ? 'animate-spin' : ''}`} strokeWidth={1.75} />
                <span>상태 새로고침</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  void window.cadpilot.copyAntigravityPrompt()
                  setOpen(false)
                }}
                className="inline-flex items-center gap-1 rounded-[6px] px-1.5 py-1 hover:bg-secondary hover:text-foreground"
              >
                <MessageSquareShare className="size-3" strokeWidth={1.75} />
                <span>질문 복사</span>
              </button>
            </div>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}

interface HardwareBomDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  state: AppStatePayload
}

export function HardwareBomDialog({
  open,
  onOpenChange,
  state
}: HardwareBomDialogProps): React.ReactElement {
  const specs = state.recipe.hardwareSpecs ?? []

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50 backdrop-blur-[3px]" />
        <Dialog.Content className="fixed inset-x-3 top-14 bottom-14 z-50 mx-auto flex flex-col rounded-[16px] border border-border bg-popover text-popover-foreground shadow-2xl nr-float-up overflow-hidden">
          <Dialog.Description className="sr-only">
            현재 파트에 필요한 체결 부품 규격과 3D 프린팅 공차 명세입니다.
          </Dialog.Description>

          <div className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-border px-4">
            <div className="flex items-center gap-2 min-w-0">
              <Wrench className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
              <Dialog.Title className="font-display text-[14px] font-normal tracking-[-0.02em] truncate">
                체결 부품 · 공차 명세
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

          <ScrollArea.Root className="flex-1 min-h-0 overflow-hidden">
            <ScrollArea.Viewport className="h-full w-full [&>div]:!block [&>div]:w-full [&>div]:min-w-0 p-3.5">
              <div className="space-y-2">
                {specs.map((hw, idx) => (
                  <div
                    key={`${hw.part}-${idx}`}
                    className="rounded-[10px] border border-border bg-card px-3 py-2.5 space-y-1 min-w-0 overflow-hidden"
                  >
                    <div className="flex items-center justify-between gap-2 min-w-0">
                      <span className="text-xs font-medium text-foreground truncate">{hw.part}</span>
                      <span className="shrink-0 rounded-[6px] border border-border bg-secondary px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums text-foreground">
                        {hw.spec}
                        {hw.qty ? ` · ${hw.qty}` : ''}
                      </span>
                    </div>
                    {hw.fitNote && (
                      <p className="text-[11px] leading-relaxed text-muted-foreground">
                        {hw.fitNote}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </ScrollArea.Viewport>
            <ScrollArea.Scrollbar
              orientation="vertical"
              className="flex w-1.5 touch-none select-none p-0.5"
            >
              <ScrollArea.Thumb className="relative flex-1 rounded-full bg-muted-foreground/30" />
            </ScrollArea.Scrollbar>
          </ScrollArea.Root>

          <div className="flex shrink-0 items-center justify-end border-t border-border px-4 py-2.5">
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
