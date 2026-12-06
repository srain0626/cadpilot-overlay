#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const ACTIVE_GUIDE_PATH = path.join(ROOT, 'guides', 'active-guide.json')
const BRIDGE_URL = 'http://127.0.0.1:27183'

async function readInput(args) {
  const stdinFlag = args.includes('--stdin')
  if (stdinFlag) {
    const chunks = []
    for await (const chunk of process.stdin) chunks.push(chunk)
    return Buffer.concat(chunks).toString('utf8')
  }
  const fileArg = args.find((a) => !a.startsWith('--'))
  if (!fileArg) {
    console.error('Usage: node scripts/push-guide.mjs <recipe.json> | --stdin')
    process.exit(1)
  }
  const resolved = path.isAbsolute(fileArg) ? fileArg : path.resolve(process.cwd(), fileArg)
  return fs.readFileSync(resolved, 'utf8')
}

async function isBridgeAlive() {
  try {
    const resp = await fetch(`${BRIDGE_URL}/health`, { signal: AbortSignal.timeout(1200) })
    return resp.ok
  } catch {
    return false
  }
}

function launchOverlayApp() {
  const electronBinary =
    process.platform === 'win32'
      ? path.join(ROOT, 'node_modules', 'electron', 'dist', 'electron.exe')
      : path.join(ROOT, 'node_modules', '.bin', 'electron')
  const builtMain = path.join(ROOT, 'out', 'main', 'index.js')

  if (fs.existsSync(builtMain) && fs.existsSync(electronBinary)) {
    const child = spawn(electronBinary, [builtMain], {
      cwd: ROOT,
      detached: true,
      stdio: 'ignore'
    })
    child.unref()
    return 'built-electron'
  }

  const child =
    process.platform === 'win32'
      ? spawn('cmd.exe', ['/c', 'npm', 'run', 'dev'], {
          cwd: ROOT,
          detached: true,
          stdio: 'ignore'
        })
      : spawn('npm', ['run', 'dev'], {
          cwd: ROOT,
          detached: true,
          stdio: 'ignore'
        })
  child.unref()
  return 'electron-vite-dev'
}

async function main() {
  const rawText = await readInput(process.argv.slice(2))
  const parsed = JSON.parse(rawText)
  if (!parsed || typeof parsed !== 'object' || !parsed.title || !Array.isArray(parsed.steps) || parsed.steps.length === 0) {
    throw new Error('Invalid PartRecipe JSON: "title" and non-empty "steps[]" are required.')
  }

  parsed.source = 'antigravity'
  if (!parsed.createdAt) parsed.createdAt = Date.now()
  if (!parsed.id) parsed.id = `agy-${Date.now().toString(36)}`

  fs.mkdirSync(path.dirname(ACTIVE_GUIDE_PATH), { recursive: true })
  fs.writeFileSync(ACTIVE_GUIDE_PATH, JSON.stringify(parsed, null, 2), 'utf8')

  let alive = await isBridgeAlive()
  let launchedMode = null

  if (!alive) {
    launchedMode = launchOverlayApp()
    const deadline = Date.now() + 18000
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 500))
      if (await isBridgeAlive()) {
        alive = true
        break
      }
    }
  }

  if (!alive) {
    console.log(
      JSON.stringify({
        ok: false,
        savedTo: ACTIVE_GUIDE_PATH,
        launchedMode,
        error: 'CadPilot Overlay launched or attempted launch, but bridge :27183 did not respond within 18s.'
      })
    )
    process.exit(2)
  }

  const resp = await fetch(`${BRIDGE_URL}/api/curriculum`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(parsed)
  })
  const resJson = await resp.json()
  console.log(
    JSON.stringify({
      ...resJson,
      launchedMode,
      savedTo: ACTIVE_GUIDE_PATH
    })
  )
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err))
  process.exit(1)
})
