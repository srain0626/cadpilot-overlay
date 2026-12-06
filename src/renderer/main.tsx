import React, { useEffect, useLayoutEffect, useState } from 'react'
import ReactDOM from 'react-dom/client'
import * as Tooltip from '@radix-ui/react-tooltip'
import type { AppStatePayload, ThemeMode } from '../shared/types'
import { HudOverlayApp } from './hud/HudOverlayApp'
import { CoachApp } from './coach/CoachApp'
import './assets/index.css'

function useThemeSync(theme: ThemeMode): void {
  useLayoutEffect(() => {
    const root = document.documentElement
    root.setAttribute('data-theme-switching', '1')
    root.setAttribute('data-theme', theme)
    root.classList.toggle('dark', theme === 'obsidian')
    void root.offsetWidth
    const frame = requestAnimationFrame(() => {
      root.removeAttribute('data-theme-switching')
    })
    return () => {
      cancelAnimationFrame(frame)
      root.removeAttribute('data-theme-switching')
    }
  }, [theme])
}

function RootApp(): React.ReactElement {
  const mode = new URLSearchParams(window.location.search).get('window') === 'hud' ? 'hud' : 'coach'
  const [state, setState] = useState<AppStatePayload | null>(null)

  useEffect(() => {
    let active = true
    void window.cadpilot.getState().then((initial) => {
      if (active) setState(initial)
    })
    const unsubscribe = window.cadpilot.onState((next) => {
      if (active) setState(next)
    })
    return () => {
      active = false
      unsubscribe()
    }
  }, [])

  useThemeSync(state?.theme ?? 'obsidian')

  if (!state) {
    return <div className="h-full w-full bg-transparent" />
  }

  return (
    <Tooltip.Provider delayDuration={240}>
      {mode === 'hud' ? <HudOverlayApp state={state} /> : <CoachApp state={state} />}
    </Tooltip.Provider>
  )
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <RootApp />
  </React.StrictMode>
)
