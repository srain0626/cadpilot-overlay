# CadPilot Overlay

English | [한국어](README.ko.md)

**License:** ISC · **Platform:** Windows 10 / 11 x64

CadPilot Overlay is an Electron desktop coach and transparent HUD overlay for Autodesk Fusion 360. An AI coding assistant generates a structured `PartRecipe` JSON for any physical part you want to model, and CadPilot renders step-by-step instructions, 3D viewport markers, toolbar highlights, and live step verification directly over Fusion 360.

It exposes a local Streamable HTTP MCP server, REST/SSE endpoints, Node.js CLI scripts, and a file watcher so any AI harness—Claude Code, Cursor, Codex CLI, Antigravity, Windsurf, Gemini CLI, or custom scripts—can drive the overlay.

---

## Requirements & Setup Realities

- **OS:** Windows 10 / 11 x64
- **Runtime:** Node.js 20+
- **CAD Host:** Autodesk Fusion 360

What works out of the box vs. what requires Fusion 360 integration:
- **Without Fusion 360 MCP:** The Coach window, built-in `phone-stand` preset, sample recipes in `guides/`, and manual step navigation work immediately.
- **With Fusion 360 MCP (`http://127.0.0.1:27182/mcp`):** Enables live telemetry (`activeCommand`, sketches, bodies, timeline), automatic step completion checks, 3D screen-projected markers, and ghost/show-me geometry scripts.
- **With `CadPilotBridge` Add-In (`http://127.0.0.1:27184`):** Replaces MCP script polling with zero-leak persistent telemetry (recommended for long modeling sessions).

---

## Quick Start

```powershell
# 1. Install dependencies
npm install

# 2. Run in development mode (HUD Overlay + Step Coach)
npm run dev

# 3. Optional: typecheck and build production bundle (outputs to out/)
npm run typecheck
npm run build
```

> **Note:** If you build the production bundle (`npm run build`), `scripts/push-guide.mjs` will automatically launch the compiled Electron app (`out/main/index.js`) whenever `:27183` is not already running, instead of spawning `npm run dev`.

---

## Using with Any AI Harness

CadPilot Overlay ships with [AGENTS.md](AGENTS.md), [CLAUDE.md](CLAUDE.md), and the full CAD coaching skill at [.agents/skills/fusion-cad-guide/SKILL.md](.agents/skills/fusion-cad-guide/SKILL.md) (including hardware tolerances in [production-hardware-specs.md](.agents/skills/fusion-cad-guide/references/production-hardware-specs.md)).

Start the overlay (`npm run dev` or `npm run build`), then connect your preferred harness:

### Claude Code
`CLAUDE.md` is read automatically at the repository root. Register the local MCP server:

```bash
claude mcp add --transport http cadpilot-overlay http://127.0.0.1:27183/mcp
```

### Cursor
Cursor reads `AGENTS.md` and `.agents/skills/fusion-cad-guide/SKILL.md`. Add `.cursor/mcp.json` in your workspace (or global Cursor MCP config):

```json
{
  "mcpServers": {
    "cadpilot-overlay": {
      "url": "http://127.0.0.1:27183/mcp"
    }
  }
}
```

### Codex CLI
Codex reads `AGENTS.md` and `.agents/skills/` automatically. Add to `~/.codex/config.toml`:

```toml
[mcp_servers.cadpilot_overlay]
url = "http://127.0.0.1:27183/mcp"
```

### Antigravity / Windsurf / Gemini CLI
Workspace skills in `.agents/skills/fusion-cad-guide/SKILL.md` are discovered automatically. Add the bridge to your `mcp_config.json`:

```json
{
  "mcpServers": {
    "cadpilot-overlay": {
      "serverUrl": "http://127.0.0.1:27183/mcp"
    }
  }
}
```

To install the skill globally for Antigravity across other workspaces:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/install-global-skill.ps1
```

### Any CLI / Scripted Harness (No MCP Required)
If your agent only has shell or file-write access, it can drive the entire workflow using the included Node.js scripts:

```powershell
# Load a recipe JSON (saves to guides/active-guide.json and auto-launches the app if closed)
node scripts/push-guide.mjs guides/nema17-robot-arm-42mm.json

# Read current step evaluation, Fusion 360 telemetry, and save a viewport screenshot
node scripts/get-state.mjs --screenshot guides/latest-fusion.png

# Push a live coaching banner + 3D marker (mm) + toolbar highlight
node scripts/push-hint.mjs --message "Close the sketch profile at the origin." --severity warning --point 0,0,0 --toolbar sketch_line

# Clear the active hint
node scripts/push-hint.mjs --clear
```

---

## Local Bridge API & MCP Reference (`127.0.0.1:27183`)

### MCP Tools (`POST http://127.0.0.1:27183/mcp`, protocol `2025-03-26`)
| Tool | Purpose |
| :--- | :--- |
| `cadpilot_load_guide` | Load a `PartRecipe` JSON curriculum into the overlay. |
| `cadpilot_push_hint` | Display a coaching banner (`message`, `severity`: `info` \| `tip` \| `warning`), optional `point3dMm`, or `toolbarHint` (`clear: true` to dismiss). |
| `cadpilot_navigate_step` | Jump to `stepIndex`, set `markCompleted`, or `patch` the active step. |
| `cadpilot_get_state` | Return progress, `stepEval`, Fusion 360 telemetry, and optional base64 PNG `screenshot`. |

### HTTP REST / SSE Endpoints
| Endpoint | Description |
| :--- | :--- |
| `GET /health` | Bridge health, Fusion connection status, active recipe and step index. |
| `GET /api/state[?screenshot=true]` | Full app state JSON and optional base64 viewport screenshot. |
| `GET /api/events` | Server-Sent Events stream for real-time state updates. |
| `POST /api/curriculum` | Load a `PartRecipe` JSON body. |
| `POST /api/hint` | Push a live hint (`DELETE /api/hint` clears it). |
| `POST /api/step` | Navigate or patch the active step. |

Writing a valid `PartRecipe` JSON directly to `guides/active-guide.json` also reloads the active guide via the built-in file watcher.

---

## Telemetry Modes (`MCP Smart` vs. `CadPilotBridge` Add-In)

Fusion 360's default MCP `script` execution accumulates an internal Python `stdout` wrapper on every call and begins returning empty strings (`""`) after roughly 370 invocations. CadPilot handles this in two ways:

1. **`MCP Smart` mode (default, zero setup):** Polls `activeCommand` (no leak) and runs the geometry/projection script only when commands change. If the limit is reached, CadPilot pauses geometry polling safely; restart Fusion 360 or press `Alt + R` to recover.
2. **`CadPilotBridge` Add-In mode (recommended, zero leak):** Installs a lightweight Python HTTP server inside Fusion 360 on `127.0.0.1:27184` for continuous 3D marker tracking without hitting the MCP script limit.

```powershell
powershell -ExecutionPolicy Bypass -File scripts/install-fusion-addin.ps1
```

Then open **Utilities > Add-Ins > Scripts and Add-Ins** (`Shift+S`) in Fusion 360, select `CadPilotBridge` under the **Add-Ins** tab, check **Run on Startup**, and click **Run**.

### Optional: Cycloid Disc Generator Script
To install the standalone Fusion 360 `CycloidDiscGenerator` script:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/install-cycloid-script.ps1
```

---

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `Alt + Left` / `Alt + Right` | Previous / next step |
| `Alt + Up` / `Alt + Down` | Previous / next sub-operation |
| `Alt + G` | Toggle translucent ghost silhouette in Fusion 360 |
| `Alt + O` | Toggle HUD overlay visibility |
| `Alt + R` | Manually refresh Fusion 360 telemetry |
| `Alt + H` | Copy current step + Fusion 360 telemetry prompt to clipboard |

---

## Repository Structure

```text
.
├── AGENTS.md                        # Cross-harness agent entrypoint & unit rules
├── CLAUDE.md                        # Claude Code instructions & MCP setup
├── .agents/skills/fusion-cad-guide/ # PartRecipe schema, modeling guardrails & hardware specs
├── src/
│   ├── main/                        # Electron main process, bridge (:27183), MCP client (:27182), presets
│   ├── preload/                     # Electron preload IPC bridge
│   ├── renderer/                    # Coach window & transparent HUD overlay (React + Tailwind v4)
│   └── shared/                      # Shared TypeScript types (PartRecipe, TelemetrySnapshot, etc.)
├── scripts/                         # CLI helpers (push-guide, get-state, push-hint) & PS1 installers
├── fusion-addin/CadPilotBridge/     # Optional zero-leak Fusion 360 Python Add-In (:27184)
├── fusion-scripts/CycloidDiscGenerator/ # Optional Fusion 360 cycloid spline generator script
└── guides/                          # Active guide file & sample PartRecipe JSONs
```

Included sample guides in `guides/`:
- `nema17-robot-arm-42mm.json`, `nema17-cycloidal-complete.json`
- `mks42d-j1-base-clamp.json`, `mks42d-j2-shoulder-pod.json`
- `noah-1b1-coupon-motor.json`, `noah-1b2-herringbone-gears.json`, `noah-1b3-carrier-hub.json`, `noah-1b4-pcb-cover-assembly.json`
