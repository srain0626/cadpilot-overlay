# CLAUDE.md

Read [AGENTS.md](AGENTS.md) and [.agents/skills/fusion-cad-guide/SKILL.md](.agents/skills/fusion-cad-guide/SKILL.md) before generating CAD recipes or inspecting Fusion 360 state.

## Quick MCP Setup for Claude Code

Start CadPilot Overlay (`npm run dev` or `npm run build` + `push-guide.mjs`), then register the local MCP bridge:

```bash
claude mcp add --transport http cadpilot-overlay http://127.0.0.1:27183/mcp
```

If MCP is not registered, you can still drive the overlay directly via `node scripts/push-guide.mjs`, `node scripts/get-state.mjs`, and `node scripts/push-hint.mjs`.
