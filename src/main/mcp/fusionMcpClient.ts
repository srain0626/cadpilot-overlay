export interface McpToolCallResult {
  ok: boolean
  text: string
  json: unknown
  raw: unknown
  error?: string
}

export class FusionMcpClient {
  private readonly url: string
  private sessionId: string | null = null
  private requestId = 1
  private queue: Promise<unknown> = Promise.resolve()

  constructor(url = 'http://127.0.0.1:27182/mcp') {
    this.url = url
  }

  public getEndpointUrl(): string {
    return this.url
  }

  public enqueue<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.queue.then(fn, fn)
    this.queue = next.then(
      () => undefined,
      () => undefined
    )
    return next
  }

  private async postJsonRpc(
    method: string,
    params?: Record<string, unknown>,
    isNotification = false,
    timeoutMs = 8000
  ): Promise<{ headers: Headers; body: unknown }> {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream'
    }
    if (this.sessionId) {
      headers['Mcp-Session-Id'] = this.sessionId
    }

    const payload: Record<string, unknown> = {
      jsonrpc: '2.0',
      method
    }
    if (!isNotification) {
      payload.id = this.requestId++
    }
    if (params !== undefined) {
      payload.params = params
    }

    try {
      const resp = await fetch(this.url, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        signal: controller.signal
      })

      const newSid = resp.headers.get('mcp-session-id')
      if (newSid) {
        this.sessionId = newSid
      }

      const text = await resp.text()
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}: ${text.slice(0, 300)}`)
      }

      if (!text.trim()) {
        return { headers: resp.headers, body: {} }
      }

      // Handle either application/json or SSE response chunks
      if (text.trimStart().startsWith('data:')) {
        const lines = text
          .split(/\r?\n/)
          .filter((l) => l.startsWith('data:'))
          .map((l) => l.slice(5).trim())
          .filter(Boolean)
        const last = lines[lines.length - 1] ?? '{}'
        return { headers: resp.headers, body: JSON.parse(last) }
      }

      return { headers: resp.headers, body: JSON.parse(text) }
    } finally {
      clearTimeout(timer)
    }
  }

  private async ensureSession(forceReset = false): Promise<void> {
    if (this.sessionId && !forceReset) return
    this.sessionId = null
    const { body } = await this.postJsonRpc('initialize', {
      protocolVersion: '2025-03-26',
      capabilities: {},
      clientInfo: { name: 'cadpilot-overlay', version: '1.0.0' }
    })
    const rpcErr = (body as { error?: { message?: string } })?.error
    if (rpcErr) {
      throw new Error(rpcErr.message || 'MCP initialize failed')
    }
    try {
      await this.postJsonRpc('notifications/initialized', undefined, true, 3000)
    } catch {
      // Some MCP adapters return 202/empty for notifications; ignore benign transport diffs
    }
  }

  public callTool(
    name: string,
    args: Record<string, unknown>,
    timeoutMs = 10000
  ): Promise<McpToolCallResult> {
    return this.enqueue(async () => {
      return this.callToolInternal(name, args, timeoutMs, false)
    })
  }

  private async callToolInternal(
    name: string,
    args: Record<string, unknown>,
    timeoutMs: number,
    isRetry: boolean
  ): Promise<McpToolCallResult> {
    try {
      await this.ensureSession(isRetry)
      const { body } = await this.postJsonRpc(
        'tools/call',
        { name, arguments: args },
        false,
        timeoutMs
      )

      const rpc = body as {
        error?: { code?: number; message?: string }
        result?: {
          content?: Array<{ type?: string; text?: string; data?: string; mimeType?: string }>
          isError?: boolean
        }
      }

      if (rpc.error) {
        const msg = rpc.error.message || 'MCP JSON-RPC error'
        if (!isRetry && (rpc.error.code === -32600 || msg.toLowerCase().includes('session'))) {
          this.sessionId = null
          return this.callToolInternal(name, args, timeoutMs, true)
        }
        return { ok: false, text: msg, json: rpc, raw: rpc, error: msg }
      }

      const content = rpc.result?.content ?? []
      const first = content[0]
      if (!first) {
        return { ok: true, text: '', json: null, raw: rpc }
      }

      if (first.type === 'image' || first.data) {
        return {
          ok: true,
          text: first.data ?? '',
          json: first,
          raw: rpc
        }
      }

      const text = first.text ?? ''
      let parsed: unknown = null
      try {
        parsed = JSON.parse(text)
      } catch {
        parsed = null
      }

      if (parsed && typeof parsed === 'object' && 'success' in parsed) {
        const obj = parsed as { success?: boolean; error?: string; message?: string }
        if (obj.success === false) {
          return {
            ok: false,
            text,
            json: parsed,
            raw: rpc,
            error: obj.error || obj.message || 'Fusion MCP call returned success=false'
          }
        }
      }

      return {
        ok: !rpc.result?.isError,
        text,
        json: parsed,
        raw: rpc,
        error: rpc.result?.isError ? text : undefined
      }
    } catch (err) {
      this.sessionId = null
      const message = err instanceof Error ? err.message : String(err)
      if (!isRetry && message.toLowerCase().includes('session')) {
        return this.callToolInternal(name, args, timeoutMs, true)
      }
      return {
        ok: false,
        text: '',
        json: null,
        raw: null,
        error: message
      }
    }
  }

  public async readActiveCommand(): Promise<McpToolCallResult> {
    return this.callTool('fusion_mcp_read', { queryType: 'activeCommand' }, 4000)
  }

  public async runReadOnlyScript(script: string, timeoutMs = 8000): Promise<McpToolCallResult> {
    return this.callTool(
      'fusion_mcp_execute',
      {
        featureType: 'script',
        object: { readOnly: true, script }
      },
      timeoutMs
    )
  }

  public async runWriteScript(script: string, timeoutMs = 15000): Promise<McpToolCallResult> {
    return this.callTool(
      'fusion_mcp_execute',
      {
        featureType: 'script',
        object: { script }
      },
      timeoutMs
    )
  }

  public async captureScreenshot(options?: {
    width?: number
    height?: number
    transparentBackground?: boolean
    direction?: string
  }): Promise<McpToolCallResult> {
    return this.callTool(
      'fusion_mcp_read',
      {
        queryType: 'screenshot',
        width: options?.width ?? 960,
        height: options?.height ?? 540,
        transparentBackground: options?.transparentBackground ?? false,
        direction: options?.direction ?? 'current'
      },
      10000
    )
  }

  public async undo(): Promise<McpToolCallResult> {
    return this.callTool('fusion_mcp_update', { featureType: 'undo' }, 6000)
  }

  public async redo(): Promise<McpToolCallResult> {
    return this.callTool('fusion_mcp_update', { featureType: 'redo' }, 6000)
  }
}
