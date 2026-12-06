#!/usr/bin/env node
const BRIDGE_URL = 'http://127.0.0.1:27183'

function parseArgs(argv) {
  const out = { severity: 'tip', clear: false }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--clear') {
      out.clear = true
    } else if (arg === '--message' && argv[i + 1]) {
      out.message = argv[++i]
    } else if (arg === '--severity' && argv[i + 1]) {
      out.severity = argv[++i]
    } else if (arg === '--point' && argv[i + 1]) {
      const nums = argv[++i].split(',').map((v) => Number(v.trim()))
      if (nums.length === 3 && nums.every((n) => !Number.isNaN(n))) {
        out.point3dMm = nums
      }
    } else if (arg === '--toolbar' && argv[i + 1]) {
      const zone = argv[++i]
      out.toolbarHint = { zone, label: argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : zone }
    }
  }
  return out
}

async function main() {
  const payload = parseArgs(process.argv.slice(2))
  if (!payload.clear && !payload.message) {
    console.error('Usage: node scripts/push-hint.mjs --message "..." [--severity tip|info|warning] [--point x,y,z] [--toolbar zone] | --clear')
    process.exit(1)
  }

  const resp = await fetch(`${BRIDGE_URL}/api/hint`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  })
  const data = await resp.json()
  console.log(JSON.stringify(data))
  if (!resp.ok) process.exit(1)
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err))
  process.exit(1)
})
