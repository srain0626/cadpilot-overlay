import React, { useState } from 'react'
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  List,
  Minus,
  Moon,
  Play,
  Sun,
  Wrench,
  X
} from 'lucide-react'
import * as Tooltip from '@radix-ui/react-tooltip'
import type { AppStatePayload } from '../../shared/types'
import { StepGuideCard } from './StepGuideCard'
import { CoachToolsPopover, HardwareBomDialog } from './CoachActionBar'
import { PartCatalogSheet } from './PartCatalogSheet'
import { CycloidGeneratorDialog } from './CycloidGeneratorDialog'

interface CoachAppProps {
  state: AppStatePayload
}

export function CoachApp({ state }: CoachAppProps): React.ReactElement {
  const [collapsed, setCollapsed] = useState(false)
  const [catalogOpen, setCatalogOpen] = useState(false)
  const [cycloidOpen, setCycloidOpen] = useState(false)
  const [bomOpen, setBomOpen] = useState(false)
  const [showMeBusy, setShowMeBusy] = useState(false)

  const toggleCollapse = async () => {
    const next = !collapsed
    setCollapsed(next)
    await window.cadpilot.setCoachCollapsed(next)
  }

  const toggleTheme = () => {
    void window.cadpilot.setTheme(state.theme === 'obsidian' ? 'mist' : 'obsidian')
  }

  const step = state.recipe.steps[state.currentStepIndex] ?? state.recipe.steps[0]
  const hasShowMe = Boolean(step?.showMeScript?.trim())
  const hasBom = (state.recipe.hardwareSpecs?.length ?? 0) > 0
  const isFirst = state.currentStepIndex <= 0
  const isLast = state.currentStepIndex >= state.recipe.steps.length - 1
  const tMode = state.telemetry.telemetryMode

  const dotTone =
    tMode === 'addin' || tMode === 'mcp_smart'
      ? 'bg-[color:var(--signal-ok)]'
      : tMode === 'degraded'
        ? 'bg-[color:var(--signal-warn)]'
        : 'bg-muted-foreground/45'

  const badgeTooltip =
    tMode === 'addin'
      ? `Fusion 360 연결됨 · 애드인 모드 (${state.telemetry.fusionVersion || 'F360'})`
      : tMode === 'mcp_smart'
        ? `Fusion 360 연결됨 · 스마트 절약 모드 (누적 ${state.telemetry.scriptCallsCount}회)`
        : tMode === 'degraded'
          ? `출력 한도 도달 (누적 ${state.telemetry.scriptCallsCount}회) — Fusion 360 재시작 필요`
          : 'Fusion 360 미연결 (127.0.0.1:27182 확인)'

  const handleShowMe = async () => {
    if (!hasShowMe || !state.telemetry.connected || showMeBusy) return
    setShowMeBusy(true)
    try {
      await window.cadpilot.showMe()
    } finally {
      setShowMeBusy(false)
    }
  }

  return (
    <div className="h-full w-full p-1.5 bg-transparent">
      <div className="nr-shell-surface relative flex h-full w-full flex-col rounded-[16px] overflow-hidden">
        {/* Draggable Architectural Header */}
        <header
          className={`coach-drag-region flex h-12 shrink-0 items-center justify-between gap-2 px-3.5 ${
            collapsed ? '' : 'border-b border-border'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Tooltip.Root>
              <Tooltip.Trigger asChild>
                <span
                  tabIndex={0}
                  className="coach-no-drag inline-flex size-4 shrink-0 items-center justify-center rounded-full"
                >
                  <span className={`size-2 rounded-full ${dotTone}`} />
                </span>
              </Tooltip.Trigger>
              <Tooltip.Portal>
                <Tooltip.Content
                  side="bottom"
                  align="start"
                  sideOffset={6}
                  className="z-50 max-w-[240px] rounded-[10px] border border-oled-border bg-oled px-2.5 py-1.5 text-[11px] leading-relaxed text-oled-foreground shadow-xl nr-popover-anim"
                >
                  {badgeTooltip}
                </Tooltip.Content>
              </Tooltip.Portal>
            </Tooltip.Root>

            <span className="font-display text-[13px] font-normal tracking-[-0.015em] truncate text-foreground">
              {state.recipe.title}
            </span>
          </div>

          <div className="coach-no-drag flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={() => setCatalogOpen(true)}
              className="rounded-[6px] p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
            >
              <List className="size-3.5" strokeWidth={1.75} />
            </button>
            {hasBom && (
              <button
                type="button"
                onClick={() => setBomOpen(true)}
                className="rounded-[6px] p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
              >
                <Wrench className="size-3.5" strokeWidth={1.75} />
              </button>
            )}
            <button
              type="button"
              onClick={toggleTheme}
              className="rounded-[6px] p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
            >
              {state.theme === 'obsidian' ? (
                <Sun className="size-3.5" strokeWidth={1.75} />
              ) : (
                <Moon className="size-3.5" strokeWidth={1.75} />
              )}
            </button>
            <button
              type="button"
              onClick={() => void toggleCollapse()}
              className="rounded-[6px] p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
            >
              {collapsed ? (
                <ChevronDown className="size-3.5" strokeWidth={1.75} />
              ) : (
                <ChevronUp className="size-3.5" strokeWidth={1.75} />
              )}
            </button>
            <button
              type="button"
              onClick={() => void window.cadpilot.minimizeCoach()}
              className="rounded-[6px] p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
            >
              <Minus className="size-3.5" strokeWidth={1.75} />
            </button>
            <button
              type="button"
              onClick={() => void window.cadpilot.quitApp()}
              className="rounded-[6px] p-1.5 text-muted-foreground hover:bg-destructive/15 hover:text-destructive"
            >
              <X className="size-3.5" strokeWidth={1.75} />
            </button>
          </div>
        </header>

        {/* Main Playlist View + Bottom Liquid Glass Dock */}
        {!collapsed && (
          <>
            <StepGuideCard
              state={state}
              onOpenCycloid={() => setCycloidOpen(true)}
              onOpenCatalog={() => setCatalogOpen(true)}
              onOpenBom={() => setBomOpen(true)}
            />

            {state.lastActionFeedback && (
              <div className="mx-3.5 mb-1.5 shrink-0 rounded-[8px] border border-border bg-secondary px-2.5 py-1 text-[11px] text-muted-foreground truncate">
                {state.lastActionFeedback.message}
              </div>
            )}

            <div className="shrink-0 px-3.5 pb-3 pt-1">
              <div className="nr-liquid-dock flex items-center justify-between gap-1 px-1.5 py-1">
                <button
                  type="button"
                  disabled={isFirst}
                  onClick={() => void window.cadpilot.prevStep()}
                  className="nr-liquid-btn inline-flex h-8 items-center gap-1 px-3 text-xs font-medium disabled:opacity-35"
                >
                  <ChevronLeft className="size-3.5" strokeWidth={1.75} />
                  <span>이전</span>
                </button>

                <span className="h-3.5 w-px shrink-0 bg-foreground/12" />

                <Tooltip.Root>
                  <Tooltip.Trigger asChild>
                    <button
                      type="button"
                      disabled={showMeBusy || !hasShowMe || !state.telemetry.connected}
                      onClick={() => void handleShowMe()}
                      className="nr-liquid-btn inline-flex h-8 items-center gap-1.5 px-3 text-xs font-medium disabled:opacity-35"
                    >
                      <Play className="size-3.5" strokeWidth={1.75} />
                      <span>시범</span>
                    </button>
                  </Tooltip.Trigger>
                  <Tooltip.Portal>
                    <Tooltip.Content
                      side="top"
                      sideOffset={8}
                      className="z-50 max-w-[220px] rounded-[10px] border border-oled-border bg-oled px-2.5 py-1.5 text-[11px] leading-relaxed text-oled-foreground shadow-xl nr-popover-anim"
                    >
                      {hasShowMe
                        ? '현재 단계를 Fusion 360에서 직접 실행해 보여줍니다.'
                        : '이 단계는 직접 선택·입력하는 단계입니다.'}
                    </Tooltip.Content>
                  </Tooltip.Portal>
                </Tooltip.Root>

                <CoachToolsPopover
                  state={state}
                  onOpenCycloid={() => setCycloidOpen(true)}
                  onOpenCatalog={() => setCatalogOpen(true)}
                  onOpenBom={() => setBomOpen(true)}
                />

                <span className="h-3.5 w-px shrink-0 bg-foreground/12" />

                <button
                  type="button"
                  data-hot={!isLast && state.stepEval.status === 'completed'}
                  disabled={isLast}
                  onClick={() => void window.cadpilot.nextStep()}
                  className="nr-liquid-btn inline-flex h-8 items-center gap-1 px-3.5 text-xs font-medium disabled:opacity-35"
                >
                  <span>다음</span>
                  <ChevronRight className="size-3.5" strokeWidth={1.75} />
                </button>
              </div>
            </div>
          </>
        )}

        <PartCatalogSheet open={catalogOpen} onOpenChange={setCatalogOpen} state={state} />
        <CycloidGeneratorDialog open={cycloidOpen} onOpenChange={setCycloidOpen} state={state} />
        <HardwareBomDialog open={bomOpen} onOpenChange={setBomOpen} state={state} />
      </div>
    </div>
  )
}
