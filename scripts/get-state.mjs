#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'

const BRIDGE_URL = 'http://127.0.0.1:27183'

async function main() {
  const args = process.argv.slice(2)
  const shotIdx = args.indexOf('--screenshot')
  const shotPath = shotIdx >= 0 ? args[shotIdx + 1] : null
  const wantShot = Boolean(shotPath)

  const resp = await fetch(`${BRIDGE_URL}/api/state${wantShot ? '?screenshot=true' : ''}`, {
    signal: AbortSignal.timeout(10000)
  })
  if (!resp.ok) {
    throw new Error(`Bridge HTTP ${resp.status}`)
  }
  const data = await resp.json()
  const state = data.state

  if (shotPath && data.screenshotBase64) {
    const absPath = path.isAbsolute(shotPath) ? shotPath : path.resolve(process.cwd(), shotPath)
    fs.mkdirSync(path.dirname(absPath), { recursive: true })
    fs.writeFileSync(absPath, Buffer.from(data.screenshotBase64, 'base64'))
  }

  const summary = {
    ok: true,
    recipe: {
      id: state.recipe.id,
      title: state.recipe.title,
      stepCount: state.recipe.steps.length
    },
    currentStepIndex: state.currentStepIndex,
    currentStep: state.recipe.steps[state.currentStepIndex]
      ? {
          id: state.recipe.steps[state.currentStepIndex].id,
          title: state.recipe.steps[state.currentStepIndex].title,
          verify: state.recipe.steps[state.currentStepIndex].verify
        }
      : null,
    stepEval: state.stepEval,
    liveHint: state.liveHint,
    projected: state.projected,
    telemetry: {
      connected: state.telemetry.connected,
      docName: state.telemetry.docName,
      workspace: state.telemetry.workspace,
      units: state.telemetry.units,
      isInSketch: state.telemetry.isInSketch,
      activeCommand: state.telemetry.activeCommand,
      viewport: state.telemetry.viewport,
      sketches: state.telemetry.sketches,
      bodies: state.telemetry.bodies,
      timeline: state.telemetry.timeline
    },
    screenshotSavedTo: shotPath && data.screenshotBase64 ? shotPath : null
  }

  console.log(JSON.stringify(summary, null, 2))
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err))
  process.exit(1)
})
