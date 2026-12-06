import React, { useEffect, useMemo, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import * as ScrollArea from '@radix-ui/react-scroll-area'
import * as Switch from '@radix-ui/react-switch'
import { AlertTriangle, CheckCircle2, Cog, Copy, Pause, Play, X } from 'lucide-react'
import type { AppStatePayload, CycloidCurveParams } from '../../shared/types'
import { HelpHint } from '../components/ui/HelpHint'

interface CycloidGeneratorDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  state: AppStatePayload
}

const DEFAULT_PARAMS: CycloidCurveParams = {
  lobes: 10,
  pitchRadiusMm: 28,
  pinDiameterMm: 5,
  eccentricityMm: 1.5,
  clearanceMm: 0.15,
  zOffsetMm: 6.2,
  applyEccentricShift: true,
  samplePoints: 110,
  includeHoles: true,
  centerHoleDiameterMm: 21,
  outputPinCount: 5,
  outputPitchRadiusMm: 17,
  outputPinDiameterMm: 4
}

const QUICK_PRESETS: Array<{ label: string; patch: Partial<CycloidCurveParams> }> = [
  {
    label: 'NEMA 17 링베어링 46mm (10:1)',
    patch: {
      lobes: 10,
      pitchRadiusMm: 17.8,
      pinDiameterMm: 5.0,
      eccentricityMm: 0.8,
      clearanceMm: 0.12,
      zOffsetMm: 6.3,
      applyEccentricShift: true,
      samplePoints: 120,
      includeHoles: true,
      centerHoleDiameterMm: 15.15,
      outputPinCount: 5,
      outputPitchRadiusMm: 10.95,
      outputPinDiameterMm: 2.0
    }
  },
  {
    label: '표준 70mm (10:1)',
    patch: {
      lobes: 10,
      pitchRadiusMm: 28,
      pinDiameterMm: 5,
      eccentricityMm: 1.5,
      clearanceMm: 0.15,
      zOffsetMm: 6.2,
      centerHoleDiameterMm: 21,
      outputPinCount: 5,
      outputPitchRadiusMm: 17,
      outputPinDiameterMm: 4
    }
  },
  {
    label: '고토크 (15:1)',
    patch: {
      lobes: 15,
      pitchRadiusMm: 35,
      pinDiameterMm: 4.5,
      eccentricityMm: 1.2,
      clearanceMm: 0.15,
      zOffsetMm: 6.2,
      centerHoleDiameterMm: 21,
      outputPinCount: 6,
      outputPitchRadiusMm: 22,
      outputPinDiameterMm: 4
    }
  },
  {
    label: '소형 (8:1)',
    patch: {
      lobes: 8,
      pitchRadiusMm: 22,
      pinDiameterMm: 4,
      eccentricityMm: 1.2,
      clearanceMm: 0.15,
      zOffsetMm: 6.2,
      centerHoleDiameterMm: 16,
      outputPinCount: 4,
      outputPitchRadiusMm: 13,
      outputPinDiameterMm: 3.5
    }
  }
]

function NumField({
  label,
  value,
  step,
  min,
  max,
  onChange
}: {
  label: string
  value: number
  step: number
  min: number
  max: number
  onChange: (v: number) => void
}): React.ReactElement {
  return (
    <label className="flex flex-col gap-1 rounded-[10px] border border-border bg-card px-2.5 py-2 min-w-0">
      <span className="text-[10.5px] text-muted-foreground truncate">{label}</span>
      <input
        type="number"
        value={Number.isFinite(value) ? value : 0}
        step={step}
        min={min}
        max={max}
        onChange={(e) => {
          const parsed = Number(e.target.value)
          if (!Number.isNaN(parsed)) onChange(parsed)
        }}
        className="w-full bg-transparent font-mono text-xs font-semibold tabular-nums text-foreground focus:outline-none"
      />
    </label>
  )
}

export function CycloidGeneratorDialog({
  open,
  onOpenChange,
  state
}: CycloidGeneratorDialogProps): React.ReactElement {
  const [params, setParams] = useState<CycloidCurveParams>(DEFAULT_PARAMS)
  const [playing, setPlaying] = useState(true)
  const [alpha, setAlpha] = useState(0)
  const [busy, setBusy] = useState(false)
  const [localMsg, setLocalMsg] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    if (state.recipe.cycloidParams) {
      setParams(state.recipe.cycloidParams)
    }
  }, [state.recipe.id, state.recipe.cycloidParams])

  useEffect(() => {
    if (!open || !playing) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let raf = 0
    let last = performance.now()
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      setAlpha((prev) => (prev + dt * 2.1) % (Math.PI * 2 * Math.max(1, params.lobes)))
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [open, playing, params.lobes])

  const geometry = useMemo(() => {
    const lobes = Math.max(4, Math.min(30, Math.round(params.lobes || 10)))
    const N = lobes + 1
    const R = Math.max(8, params.pitchRadiusMm || 28)
    const Dr = Math.max(1, params.pinDiameterMm || 5)
    const E = Math.max(0.2, params.eccentricityMm || 1.5)
    const clr = Math.max(0, params.clearanceMm || 0)
    const Rr = Dr / 2 + clr
    const K = R / (E * N)
    const undercutOk = K > 1.02

    const pts: Array<[number, number]> = []
    let minR = Infinity
    let maxR = 0
    const samples = 110
    for (let i = 0; i < samples; i++) {
      const t = (2 * Math.PI * i) / samples
      const psi = Math.atan2(Math.sin((1 - N) * t), K - Math.cos((1 - N) * t))
      const x = R * Math.cos(t) - Rr * Math.cos(t + psi) - E * Math.cos(N * t)
      const y = -R * Math.sin(t) + Rr * Math.sin(t + psi) + E * Math.sin(N * t)
      pts.push([x, y])
      const r = Math.hypot(x, y)
      if (r < minR) minR = r
      if (r > maxR) maxR = r
    }

    const pathD =
      pts
        .map(([x, y], idx) => `${idx === 0 ? 'M' : 'L'} ${x.toFixed(2)} ${(-y).toFixed(2)}`)
        .join(' ') + ' Z'

    const pins: Array<[number, number]> = []
    for (let k = 0; k < N; k++) {
      const ang = (2 * Math.PI * k) / N
      pins.push([R * Math.cos(ang), -R * Math.sin(ang)])
    }

    const outHoleR = (params.outputPinDiameterMm + 2 * E + 0.2) / 2
    const outHoles: Array<[number, number]> = []
    for (let k = 0; k < Math.max(3, Math.round(params.outputPinCount)); k++) {
      const ang = (2 * Math.PI * k) / Math.max(3, Math.round(params.outputPinCount))
      outHoles.push([
        params.outputPitchRadiusMm * Math.cos(ang),
        -params.outputPitchRadiusMm * Math.sin(ang)
      ])
    }

    const viewSpan = R + Dr + 4
    return {
      lobes,
      N,
      R,
      pinR: Dr / 2,
      E,
      K,
      undercutOk,
      pathD,
      pins,
      outHoles,
      outHoleR,
      centerHoleR: params.centerHoleDiameterMm / 2,
      outerDia: maxR * 2,
      innerDia: minR * 2,
      viewSpan
    }
  }, [params])

  const shiftX = playing
    ? geometry.E * Math.cos(alpha)
    : params.applyEccentricShift
      ? geometry.E
      : 0
  const shiftY = playing ? -geometry.E * Math.sin(alpha) : 0
  const rotDeg = playing ? (alpha / geometry.lobes) * (180 / Math.PI) : 0

  const handleGenerate = async () => {
    setBusy(true)
    setLocalMsg(null)
    try {
      const next = await window.cadpilot.generateCycloidCurve(params)
      if (next.lastActionFeedback) {
        setLocalMsg({ ok: next.lastActionFeedback.ok, text: next.lastActionFeedback.message })
        if (next.lastActionFeedback.ok) {
          onOpenChange(false)
        }
      }
    } finally {
      setBusy(false)
    }
  }

  const handleCopyScript = async () => {
    setBusy(true)
    try {
      const fb = await window.cadpilot.copyCycloidScript(params)
      setLocalMsg({ ok: fb.ok, text: fb.message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50 backdrop-blur-[3px]" />
        <Dialog.Content className="fixed inset-x-3 top-10 bottom-10 z-50 mx-auto flex flex-col rounded-[16px] border border-border bg-popover text-popover-foreground shadow-2xl nr-float-up overflow-hidden">
          <Dialog.Description className="sr-only">
            감속비와 치수를 조절해 맞물림을 확인하고 Fusion 360 스케치로 바로 생성합니다.
          </Dialog.Description>

          {/* Header */}
          <div className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-border px-4">
            <div className="flex items-center gap-2 min-w-0">
              <Cog className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
              <Dialog.Title className="font-display text-[14px] font-normal tracking-[-0.02em] truncate">
                사이클로이드 곡선 생성기
              </Dialog.Title>
              <HelpHint
                text="에피트로코이드 수식으로 언더컷 없는 닫힌 스플라인 곡선과 중심·출력 홀을 Fusion 360 스케치에 바로 생성합니다."
                side="bottom"
              />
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
              <div className="space-y-3">
                {/* Matte Architectural 2D CAD Meshing Stage */}
                <div className="nr-obsidian-stage rounded-[16px] p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10.5px] font-medium tabular-nums text-oled-muted">
                      {geometry.lobes}:1 감속 맞물림 미리보기
                    </span>
                    <button
                      type="button"
                      onClick={() => setPlaying((p) => !p)}
                      className="inline-flex items-center gap-1 rounded-[6px] border border-oled-border bg-oled-elevated px-2 py-0.5 text-[10px] font-medium text-oled-foreground hover:bg-white/10"
                    >
                      {playing ? (
                        <Pause className="size-3" strokeWidth={1.75} />
                      ) : (
                        <Play className="size-3" strokeWidth={1.75} />
                      )}
                      <span>{playing ? '일시정지' : '회전'}</span>
                    </button>
                  </div>

                  <div className="flex items-center justify-center">
                    <svg
                      viewBox={`${-geometry.viewSpan} ${-geometry.viewSpan} ${geometry.viewSpan * 2} ${geometry.viewSpan * 2}`}
                      className="h-40 w-40 overflow-visible"
                    >
                      {/* Pitch circle */}
                      <circle
                        cx={0}
                        cy={0}
                        r={geometry.R}
                        fill="none"
                        stroke="rgba(240, 243, 242, 0.16)"
                        strokeWidth={0.45}
                        strokeDasharray="1.6 1.6"
                      />
                      {/* Cycloidal Disc (Matte Chalk Drafting Linework) */}
                      <g
                        transform={`translate(${shiftX.toFixed(3)}, ${shiftY.toFixed(3)}) rotate(${rotDeg.toFixed(2)})`}
                      >
                        <path
                          d={geometry.pathD}
                          fill="rgba(240, 243, 242, 0.10)"
                          stroke="#e8ecea"
                          strokeWidth={0.65}
                        />
                        {params.includeHoles && (
                          <>
                            <circle
                              cx={0}
                              cy={0}
                              r={geometry.centerHoleR}
                              fill="rgba(8, 11, 14, 0.88)"
                              stroke="rgba(240, 243, 242, 0.45)"
                              strokeWidth={0.45}
                            />
                            {geometry.outHoles.map(([hx, hy], idx) => (
                              <circle
                                key={idx}
                                cx={hx}
                                cy={hy}
                                r={geometry.outHoleR}
                                fill="rgba(8, 11, 14, 0.88)"
                                stroke="rgba(240, 243, 242, 0.40)"
                                strokeWidth={0.45}
                              />
                            ))}
                          </>
                        )}
                        <circle cx={0} cy={0} r={0.85} fill="#e8ecea" />
                      </g>

                      {/* Fixed Outer Ring Pins (Muted Sand / Brass) */}
                      {geometry.pins.map(([px, py], idx) => (
                        <circle
                          key={idx}
                          cx={px}
                          cy={py}
                          r={geometry.pinR}
                          fill="rgba(191, 160, 116, 0.18)"
                          stroke="#bfa074"
                          strokeWidth={0.55}
                        />
                      ))}

                      {/* Origin center */}
                      <circle cx={0} cy={0} r={0.6} fill="rgba(240, 243, 242, 0.65)" />
                    </svg>
                  </div>

                  {/* Metrics */}
                  <div className="grid grid-cols-3 gap-1.5 text-center">
                    <div className="rounded-[8px] border border-oled-border bg-oled-elevated px-2 py-1.5">
                      <div className="text-[9.5px] text-oled-muted">감속비 · 핀</div>
                      <div className="font-mono text-[11px] font-semibold tabular-nums text-oled-foreground">
                        {geometry.lobes}:1 ({geometry.N}핀)
                      </div>
                    </div>
                    <div className="rounded-[8px] border border-oled-border bg-oled-elevated px-2 py-1.5">
                      <div className="text-[9.5px] text-oled-muted">언더컷 계수 K</div>
                      <div
                        className={`font-mono text-[11px] font-semibold tabular-nums ${
                          !geometry.undercutOk
                            ? 'text-destructive'
                            : geometry.K < 1.15
                              ? 'text-[color:var(--signal-warn)]'
                              : 'text-[color:var(--signal-ok)]'
                        }`}
                      >
                        {geometry.K.toFixed(2)} {geometry.undercutOk ? '정상' : '위험'}
                      </div>
                    </div>
                    <div className="rounded-[8px] border border-oled-border bg-oled-elevated px-2 py-1.5">
                      <div className="text-[9.5px] text-oled-muted">디스크 외경</div>
                      <div className="font-mono text-[11px] font-semibold tabular-nums text-oled-foreground">
                        Ø{geometry.outerDia.toFixed(1)} mm
                      </div>
                    </div>
                  </div>
                </div>

                {!geometry.undercutOk && (
                  <div className="flex items-start gap-2 rounded-[10px] border border-destructive/40 bg-destructive/10 p-2.5 text-[11px] text-destructive">
                    <AlertTriangle className="mt-0.5 size-3.5 shrink-0" strokeWidth={1.75} />
                    <span>언더컷 위험 (K ≤ 1.02). 피치 반지름 R을 키우거나 편심량 E를 줄이세요.</span>
                  </div>
                )}

                {/* Quick Presets */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {QUICK_PRESETS.map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => setParams((prev) => ({ ...prev, ...p.patch }))}
                      className="rounded-[6px] border border-border bg-secondary px-2.5 py-1 text-[10.5px] font-medium text-foreground hover:bg-accent"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                {/* Parameter Inputs */}
                <div className="grid grid-cols-2 gap-1.5">
                  <NumField
                    label="로브 수 (감속비 N)"
                    value={params.lobes}
                    step={1}
                    min={4}
                    max={30}
                    onChange={(v) => setParams((p) => ({ ...p, lobes: Math.round(v) }))}
                  />
                  <NumField
                    label="피치 반지름 R (mm)"
                    value={params.pitchRadiusMm}
                    step={0.5}
                    min={8}
                    max={120}
                    onChange={(v) => setParams((p) => ({ ...p, pitchRadiusMm: v }))}
                  />
                  <NumField
                    label="링 핀 직경 Dr (mm)"
                    value={params.pinDiameterMm}
                    step={0.5}
                    min={1}
                    max={25}
                    onChange={(v) => setParams((p) => ({ ...p, pinDiameterMm: v }))}
                  />
                  <NumField
                    label="편심량 E (mm)"
                    value={params.eccentricityMm}
                    step={0.1}
                    min={0.2}
                    max={10}
                    onChange={(v) => setParams((p) => ({ ...p, eccentricityMm: v }))}
                  />
                  <NumField
                    label="프린팅 공차 (mm)"
                    value={params.clearanceMm}
                    step={0.05}
                    min={0}
                    max={1.5}
                    onChange={(v) => setParams((p) => ({ ...p, clearanceMm: v }))}
                  />
                  <NumField
                    label="평면 높이 Z (mm)"
                    value={params.zOffsetMm}
                    step={0.5}
                    min={0}
                    max={100}
                    onChange={(v) => setParams((p) => ({ ...p, zOffsetMm: v }))}
                  />
                </div>

                {/* Switches */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 rounded-[10px] border border-border bg-card px-3 py-2">
                    <span className="text-xs font-medium truncate">편심(+E) 위치에 배치</span>
                    <Switch.Root
                      checked={params.applyEccentricShift}
                      onCheckedChange={(v) => setParams((p) => ({ ...p, applyEccentricShift: v }))}
                      className="relative h-5 w-9 shrink-0 rounded-full bg-muted data-[state=checked]:bg-primary transition-colors"
                    >
                      <Switch.Thumb className="block size-4 translate-x-0.5 rounded-full bg-primary-foreground shadow transition-transform data-[state=checked]:translate-x-[18px]" />
                    </Switch.Root>
                  </div>

                  <div className="flex items-center justify-between gap-2 rounded-[10px] border border-border bg-card px-3 py-2">
                    <span className="text-xs font-medium truncate">
                      중심 홀(Ø{params.centerHoleDiameterMm}) · 출력 홀({params.outputPinCount}개) 포함
                    </span>
                    <Switch.Root
                      checked={params.includeHoles}
                      onCheckedChange={(v) => setParams((p) => ({ ...p, includeHoles: v }))}
                      className="relative h-5 w-9 shrink-0 rounded-full bg-muted data-[state=checked]:bg-primary transition-colors"
                    >
                      <Switch.Thumb className="block size-4 translate-x-0.5 rounded-full bg-primary-foreground shadow transition-transform data-[state=checked]:translate-x-[18px]" />
                    </Switch.Root>
                  </div>
                </div>

                {localMsg && (
                  <div
                    className={`flex items-center gap-1.5 rounded-[10px] border border-border bg-secondary px-3 py-2 text-[11px] ${
                      localMsg.ok ? 'text-[color:var(--signal-ok)]' : 'text-[color:var(--signal-warn)]'
                    }`}
                  >
                    {localMsg.ok ? (
                      <CheckCircle2 className="size-3.5 shrink-0" strokeWidth={1.75} />
                    ) : (
                      <AlertTriangle className="size-3.5 shrink-0" strokeWidth={1.75} />
                    )}
                    <span className="leading-snug text-foreground">{localMsg.text}</span>
                  </div>
                )}
              </div>
            </ScrollArea.Viewport>
            <ScrollArea.Scrollbar
              orientation="vertical"
              className="flex w-1.5 touch-none select-none p-0.5"
            >
              <ScrollArea.Thumb className="relative flex-1 rounded-full bg-muted-foreground/30" />
            </ScrollArea.Scrollbar>
          </ScrollArea.Root>

          {/* Footer Buttons */}
          <div className="flex shrink-0 items-center gap-2 border-t border-border px-4 py-2.5">
            <button
              type="button"
              disabled={busy || !geometry.undercutOk}
              onClick={() => void handleCopyScript()}
              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-[8px] border border-border bg-secondary px-3 text-xs font-medium text-foreground hover:bg-accent disabled:opacity-40"
            >
              <Copy className="size-3.5" strokeWidth={1.75} />
              <span>스크립트 복사</span>
            </button>
            <button
              type="button"
              disabled={busy || !geometry.undercutOk || !state.telemetry.connected}
              onClick={() => void handleGenerate()}
              className="flex-1 inline-flex h-8 items-center justify-center gap-1.5 rounded-[8px] bg-primary px-3 text-xs font-medium text-primary-foreground hover:opacity-90 disabled:opacity-40"
            >
              <Cog className="size-3.5" strokeWidth={1.75} />
              <span>{busy ? '생성 중...' : 'Fusion 360에 곡선 생성'}</span>
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
