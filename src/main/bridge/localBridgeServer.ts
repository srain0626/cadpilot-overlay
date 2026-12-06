import { createServer, IncomingMessage, Server, ServerResponse } from 'node:http'
import { randomUUID } from 'node:crypto'
import type { AntigravityHint, AppStatePayload, CadStep, PartRecipe, ToolbarHintSpec } from '../../shared/types'
import { normalizeRecipe } from './recipeValidator'

export interface BridgeCallbacks {
  getState: () => AppStatePayload
  captureScreenshotBase64: () => Promise<string | null>
  loadRecipe: (recipe: PartRecipe, sourceLabel: string) => void
  pushHint: (hint: AntigravityHint) => void
  clearHint: () => void
  navigateOrPatchStep: (opts: {
    stepIndex?: number
    markCompleted?: boolean
    patch?: Partial<CadStep>
  }) => { stepIndex: number; totalSteps: number }
}

const MCP_TOOLS = [
  {
    name: 'cadpilot_load_guide',
    description:
      'Load a structured PartRecipe JSON curriculum into CadPilot Overlay so the user can model the object step-by-step directly inside Fusion 360.',
    inputSchema: {
      type: 'object',
      properties: {
        recipe: {
          type: 'object',
          description:
            'PartRecipe object with title, buildMode ("concept" | "production"), optional hardwareSpecs[], targetDimensionsMm, steps[], optional ghostScript'
        }
      },
      required: ['recipe']
    }
  },
  {
    name: 'cadpilot_push_hint',
    description:
      'Push a live coaching hint banner and optional 3D spatial marker (point3dMm) or toolbar highlight to the Fusion 360 HUD overlay.',
    inputSchema: {
      type: 'object',
      properties: {
        message: { type: 'string', description: 'Korean coaching hint to display on the HUD' },
        severity: { type: 'string', enum: ['info', 'tip', 'warning'] },
        point3dMm: {
          type: 'array',
          items: { type: 'number' },
          minItems: 3,
          maxItems: 3,
          description: 'Optional 3D point [x, y, z] in mm to highlight in the Fusion 360 viewport'
        },
        toolbarHint: {
          type: 'object',
          properties: {
            zone: { type: 'string' },
            label: { type: 'string' },
            relativeXRatio: { type: 'number' }
          }
        },
        clear: { type: 'boolean', description: 'Set true to clear the current hint' }
      }
    }
  },
  {
    name: 'cadpilot_navigate_step',
    description:
      'Jump to a specific step index, mark the current step completed, or patch dimensions/instructions on the active step.',
    inputSchema: {
      type: 'object',
      properties: {
        stepIndex: { type: 'number' },
        markCompleted: { type: 'boolean' },
        patch: { type: 'object' }
      }
    }
  },
  {
    name: 'cadpilot_get_state',
    description:
      'Read current learning progress, active step evaluation, Fusion 360 telemetry (activeCommand, sketches, bodies, timeline), and optionally a live Fusion viewport PNG screenshot (base64).',
    inputSchema: {
      type: 'object',
      properties: {
        screenshot: { type: 'boolean', description: 'Include base64 PNG viewport screenshot' }
      }
    }
  }
]

export class LocalBridgeServer {
  private readonly port: number
  private readonly callbacks: BridgeCallbacks
  private server: Server | null = null
  private sseClients = new Set<ServerResponse>()
  private mcpSessions = new Set<string>()
  private listening = false

  constructor(callbacks: BridgeCallbacks, port = 27183) {
    this.callbacks = callbacks
    this.port = port
  }

  public isListening(): boolean {
    return this.listening
  }

  public getPort(): number {
    return this.port
  }

  public start(): Promise<void> {
    return new Promise((resolve) => {
      if (this.server) {
        resolve()
        return
      }
      this.server = createServer((req, res) => {
        void this.handleRequest(req, res)
      })
      this.server.on('error', (err) => {
        this.listening = false
        console.error('[LocalBridgeServer] error:', err.message)
        resolve()
      })
      this.server.listen(this.port, '127.0.0.1', () => {
        this.listening = true
        resolve()
      })
    })
  }

  public stop(): void {
    for (const client of this.sseClients) {
      try {
        client.end()
      } catch {
        // ignore
      }
    }
    this.sseClients.clear()
    if (this.server) {
      this.server.close()
      this.server = null
    }
    this.listening = false
  }

  public broadcastEvent(event: string, payload: unknown): void {
    const data = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`
    for (const client of this.sseClients) {
      try {
        client.write(data)
      } catch {
        this.sseClients.delete(client)
      }
    }
  }

  private readBody(req: IncomingMessage): Promise<string> {
    return new Promise((resolve, reject) => {
      const chunks: Buffer[] = []
      let size = 0
      req.on('data', (chunk: Buffer) => {
        size += chunk.length
        if (size > 8 * 1024 * 1024) {
          reject(new Error('Payload too large'))
          return
        }
        chunks.push(chunk)
      })
      req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
      req.on('error', reject)
    })
  }

  private sendJson(res: ServerResponse, status: number, data: unknown, extraHeaders?: Record<string, string>): void {
    const body = JSON.stringify(data)
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      ...extraHeaders
    })
    res.end(body)
  }

  private async handleRequest(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const urlObj = new URL(req.url ?? '/', `http://127.0.0.1:${this.port}`)
    const path = urlObj.pathname

    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Accept, Mcp-Session-Id'
      })
      res.end()
      return
    }

    try {
      if (req.method === 'GET' && path === '/health') {
        const st = this.callbacks.getState()
        this.sendJson(res, 200, {
          ok: true,
          app: 'cadpilot-overlay',
          bridgePort: this.port,
          fusionConnected: st.telemetry.connected,
          recipeId: st.recipe.id,
          recipeTitle: st.recipe.title,
          currentStepIndex: st.currentStepIndex,
          totalSteps: st.recipe.steps.length
        })
        return
      }

      if (req.method === 'GET' && path === '/api/state') {
        const includeShot = urlObj.searchParams.get('screenshot') === 'true'
        const st = this.callbacks.getState()
        const screenshotBase64 = includeShot ? await this.callbacks.captureScreenshotBase64() : null
        this.sendJson(res, 200, {
          ok: true,
          state: st,
          screenshotBase64
        })
        return
      }

      if (req.method === 'GET' && path === '/api/events') {
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache',
          Connection: 'keep-alive',
          'Access-Control-Allow-Origin': '*'
        })
        res.write(`event: ready\ndata: ${JSON.stringify({ ok: true })}\n\n`)
        this.sseClients.add(res)
        req.on('close', () => {
          this.sseClients.delete(res)
        })
        return
      }

      if (req.method === 'POST' && path === '/api/curriculum') {
        const rawText = await this.readBody(req)
        const parsed = JSON.parse(rawText) as Record<string, unknown>
        const candidate = parsed.recipe && typeof parsed.recipe === 'object' ? parsed.recipe : parsed
        const recipe = normalizeRecipe(candidate, 'antigravity')
        this.callbacks.loadRecipe(recipe, 'Antigravity HTTP')
        this.sendJson(res, 200, {
          ok: true,
          recipeId: recipe.id,
          title: recipe.title,
          stepCount: recipe.steps.length
        })
        return
      }

      if (req.method === 'POST' && path === '/api/hint') {
        const rawText = await this.readBody(req)
        const parsed = JSON.parse(rawText) as {
          message?: string
          severity?: 'info' | 'tip' | 'warning'
          point3dMm?: [number, number, number]
          toolbarHint?: ToolbarHintSpec
          clear?: boolean
        }
        if (parsed.clear || !parsed.message?.trim()) {
          this.callbacks.clearHint()
          this.sendJson(res, 200, { ok: true, cleared: true })
          return
        }
        const hint: AntigravityHint = {
          id: `hint-${Date.now().toString(36)}`,
          message: parsed.message.trim(),
          severity: parsed.severity ?? 'tip',
          point3dMm:
            Array.isArray(parsed.point3dMm) && parsed.point3dMm.length === 3
              ? [Number(parsed.point3dMm[0]), Number(parsed.point3dMm[1]), Number(parsed.point3dMm[2])]
              : undefined,
          toolbarHint: parsed.toolbarHint,
          createdAt: Date.now()
        }
        this.callbacks.pushHint(hint)
        this.sendJson(res, 200, { ok: true, hint })
        return
      }

      if (req.method === 'DELETE' && path === '/api/hint') {
        this.callbacks.clearHint()
        this.sendJson(res, 200, { ok: true, cleared: true })
        return
      }

      if (req.method === 'POST' && path === '/api/step') {
        const rawText = await this.readBody(req)
        const parsed = JSON.parse(rawText) as {
          stepIndex?: number
          markCompleted?: boolean
          patch?: Partial<CadStep>
        }
        const result = this.callbacks.navigateOrPatchStep(parsed)
        this.sendJson(res, 200, { ok: true, ...result })
        return
      }

      if (req.method === 'POST' && path === '/mcp') {
        await this.handleMcpRpc(req, res)
        return
      }

      this.sendJson(res, 404, { ok: false, error: `Not found: ${req.method} ${path}` })
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      this.sendJson(res, 400, { ok: false, error: message })
    }
  }

  private async handleMcpRpc(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const rawText = await this.readBody(req)
    const rpc = JSON.parse(rawText) as {
      jsonrpc?: string
      id?: string | number | null
      method?: string
      params?: Record<string, unknown>
    }

    const id = rpc.id ?? null
    const method = rpc.method ?? ''

    if (method === 'initialize') {
      const sid = randomUUID()
      this.mcpSessions.add(sid)
      this.sendJson(
        res,
        200,
        {
          jsonrpc: '2.0',
          id,
          result: {
            protocolVersion: '2025-03-26',
            capabilities: { tools: { listChanged: false } },
            serverInfo: { name: 'cadpilot-overlay-bridge', version: '1.0.0' }
          }
        },
        { 'Mcp-Session-Id': sid }
      )
      return
    }

    if (method === 'notifications/initialized') {
      res.writeHead(202, { 'Access-Control-Allow-Origin': '*' })
      res.end()
      return
    }

    if (method === 'tools/list') {
      this.sendJson(res, 200, {
        jsonrpc: '2.0',
        id,
        result: { tools: MCP_TOOLS }
      })
      return
    }

    if (method === 'tools/call') {
      const params = rpc.params ?? {}
      const toolName = String(params.name ?? '')
      const args = (params.arguments && typeof params.arguments === 'object'
        ? params.arguments
        : {}) as Record<string, unknown>

      if (toolName === 'cadpilot_load_guide') {
        const candidate = args.recipe && typeof args.recipe === 'object' ? args.recipe : args
        const recipe = normalizeRecipe(candidate, 'antigravity')
        this.callbacks.loadRecipe(recipe, 'Antigravity MCP')
        this.sendJson(res, 200, {
          jsonrpc: '2.0',
          id,
          result: {
            content: [
              {
                type: 'text',
                text: JSON.stringify({
                  ok: true,
                  recipeId: recipe.id,
                  title: recipe.title,
                  stepCount: recipe.steps.length
                })
              }
            ]
          }
        })
        return
      }

      if (toolName === 'cadpilot_push_hint') {
        if (args.clear) {
          this.callbacks.clearHint()
        } else {
          const hint: AntigravityHint = {
            id: `hint-${Date.now().toString(36)}`,
            message: String(args.message ?? ''),
            severity: (args.severity as AntigravityHint['severity']) ?? 'tip',
            point3dMm:
              Array.isArray(args.point3dMm) && args.point3dMm.length === 3
                ? [Number(args.point3dMm[0]), Number(args.point3dMm[1]), Number(args.point3dMm[2])]
                : undefined,
            toolbarHint: args.toolbarHint as ToolbarHintSpec | undefined,
            createdAt: Date.now()
          }
          this.callbacks.pushHint(hint)
        }
        this.sendJson(res, 200, {
          jsonrpc: '2.0',
          id,
          result: { content: [{ type: 'text', text: JSON.stringify({ ok: true }) }] }
        })
        return
      }

      if (toolName === 'cadpilot_navigate_step') {
        const result = this.callbacks.navigateOrPatchStep({
          stepIndex: typeof args.stepIndex === 'number' ? args.stepIndex : undefined,
          markCompleted: Boolean(args.markCompleted),
          patch: args.patch as Partial<CadStep> | undefined
        })
        this.sendJson(res, 200, {
          jsonrpc: '2.0',
          id,
          result: { content: [{ type: 'text', text: JSON.stringify({ ok: true, ...result }) }] }
        })
        return
      }

      if (toolName === 'cadpilot_get_state') {
        const st = this.callbacks.getState()
        const shot = args.screenshot ? await this.callbacks.captureScreenshotBase64() : null
        const content: Array<Record<string, unknown>> = [
          {
            type: 'text',
            text: JSON.stringify({
              recipe: { id: st.recipe.id, title: st.recipe.title, stepsCount: st.recipe.steps.length },
              currentStepIndex: st.currentStepIndex,
              currentStep: st.recipe.steps[st.currentStepIndex],
              stepEval: st.stepEval,
              telemetry: {
                connected: st.telemetry.connected,
                docName: st.telemetry.docName,
                workspace: st.telemetry.workspace,
                units: st.telemetry.units,
                isInSketch: st.telemetry.isInSketch,
                activeCommand: st.telemetry.activeCommand,
                sketches: st.telemetry.sketches,
                bodies: st.telemetry.bodies,
                timeline: st.telemetry.timeline
              }
            })
          }
        ]
        if (shot) {
          content.push({ type: 'image', mimeType: 'image/png', data: shot })
        }
        this.sendJson(res, 200, { jsonrpc: '2.0', id, result: { content } })
        return
      }

      this.sendJson(res, 200, {
        jsonrpc: '2.0',
        id,
        error: { code: -32601, message: `Unknown tool: ${toolName}` }
      })
      return
    }

    this.sendJson(res, 200, {
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: `Unsupported MCP method: ${method}` }
    })
  }
}
