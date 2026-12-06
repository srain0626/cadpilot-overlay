# CadPilot Overlay — Agent Instructions

This repository provides **CadPilot Overlay**, an Electron transparent HUD + step-by-step coach that guides users through Autodesk Fusion 360 modeling tasks.

## Skill & Hardware Reference

Before generating a CAD guide or diagnosing a Fusion 360 session, read:
- [fusion-cad-guide SKILL.md](.agents/skills/fusion-cad-guide/SKILL.md) — full `PartRecipe` JSON schema, `verify.kind` rules, `spatialTarget` / `toolbarHint` enums, and modeling guardrails.
- [production-hardware-specs.md](.agents/skills/fusion-cad-guide/references/production-hardware-specs.md) — verified tolerances and dimensions for heat-set inserts, bearings, bolts, and motor mounts (`buildMode: "production"`).

## Driving CadPilot Overlay (3 Options)

### 1. Streamable HTTP MCP (`http://127.0.0.1:27183/mcp`)
Available MCP tools:
- `cadpilot_load_guide` — load a `PartRecipe` JSON into the overlay.
- `cadpilot_push_hint` — show a coaching banner (`message`, `severity`) and optional 3D marker (`point3dMm`) or toolbar highlight (`toolbarHint`). Set `clear: true` to dismiss.
- `cadpilot_navigate_step` — jump to `stepIndex`, set `markCompleted`, or `patch` the active step.
- `cadpilot_get_state` — read learning progress, `stepEval`, Fusion 360 telemetry (`activeCommand`, `sketches`, `bodies`, `timeline`), and optional base64 PNG `screenshot`.

### 2. Node.js CLI Helpers (No MCP Required)
- Push a guide (auto-launches the Electron app if `:27183` is not listening):
  ```powershell
  node scripts/push-guide.mjs guides/<slug>.json
  ```
- Inspect current state and save a viewport screenshot:
  ```powershell
  node scripts/get-state.mjs --screenshot guides/latest-fusion.png
  ```
- Push or clear a live 3D hint:
  ```powershell
  node scripts/push-hint.mjs --message "..." --severity warning --point 0,0,0 --toolbar sketch_line
  node scripts/push-hint.mjs --clear
  ```

### 3. Direct HTTP REST or File Watch
- REST endpoints on `http://127.0.0.1:27183`: `GET /health`, `GET /api/state[?screenshot=true]`, `GET /api/events` (SSE), `POST /api/curriculum`, `POST /api/hint`, `DELETE /api/hint`, `POST /api/step`.
- File watcher: writing a valid `PartRecipe` JSON to `guides/active-guide.json` automatically reloads the guide while the app is running.

## Critical Unit Rule

- `PartRecipe` JSON fields (`targetDimensionsMm`, `verify`, `spatialTarget.point3dMm`) are in **millimeters (`mm`)**.
- Embedded Fusion 360 Python scripts (`showMeScript`, `ghostScript`) use Fusion's internal **centimeters (`cm = mm / 10.0`)**.
