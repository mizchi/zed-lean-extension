import http from 'node:http'
import { randomBytes } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { WebSocketServer, WebSocket } from 'ws'
import { SuggestionReview } from './suggestion-review.mjs'
import { loogleQuery, MAX_QUERY_LENGTH } from './loogle-query.mjs'
import { sorryWarnings, unfinishedProofs } from './proof-workflow.mjs'
import { filterTraceMatches } from './trace-filter.mjs'

const dist = new URL('./dist/', import.meta.resolve('@leanprover/infoview/package.json'))
const assets = new Map([
  ['/', new URL('index.html', import.meta.url)],
  ['/client.js', new URL('client.js', import.meta.url)],
  ['/proof-tools.js', new URL('proof-tools.js', import.meta.url)],
  ['/review', new URL('review.html', import.meta.url)],
  ['/review.js', new URL('review.js', import.meta.url)],
  ['/loogle', new URL('loogle.html', import.meta.url)],
  ['/loogle.js', new URL('loogle.js', import.meta.url)],
  ...[
    'index.production.min.js',
    'react.production.min.js',
    'react-dom.production.min.js',
    'react-jsx-runtime.production.min.js',
    'index.css',
    'codicon.ttf',
  ].map((f) => ['/' + f, new URL(f, dist)]),
])
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', ttf: 'font/ttf' }
const diag = 'textDocument/publishDiagnostics'
const progress = '$/lean/fileProgress'

export class InteractiveView {
  constructor(transport) {
    this.transport = transport
    this.documents = new Map()
    this.clients = new Set()
    this.reviewClients = new Set()
    this.token = randomBytes(32).toString('hex')
    this.reviewToken = randomBytes(32).toString('hex')
  }
  broadcast(method, ...args) {
    for (const client of this.clients) client.send(JSON.stringify({ method, args }))
  }
  fromEditor(method, params) {
    const uri = params?.textDocument?.uri
    if (!uri) return
    if (method === 'textDocument/didOpen')
      this.documents.set(uri, {
        version: params.textDocument.version,
        reviewId: params.lean4mzReviewId,
      })
    const doc = this.documents.get(uri)
    if (!doc) return
    if (method === 'textDocument/didChange') {
      doc.version = params.textDocument.version
      delete doc[diag]
      this.broadcast('sentClientNotification', method, params)
      // Small edits can finish before Lean emits a nonempty progress range. Mark the
      // affected suffix pending until its real fileProgress arrives, even at a fixed cursor.
      const line = params.contentChanges.reduce(
        (start, change) => Math.min(start, change.range?.start.line ?? 0),
        2147483647,
      )
      const pending = {
        textDocument: params.textDocument,
        processing: [
          {
            range: {
              start: { line, character: 0 },
              end: { line: 2147483647, character: 0 },
            },
          },
        ],
      }
      doc[progress] = pending
      this.broadcast('gotServerNotification', progress, pending)
    }
    if (method === 'textDocument/didClose') {
      this.documents.delete(uri)
      if (this.cursor?.uri === uri) this.cursor = undefined
      this.broadcast('sentClientNotification', method, params)
    }
    const pos =
      method === 'textDocument/documentHighlight'
        ? params.position
        : method === 'textDocument/codeAction' && !params.context?.only
          ? params.range?.start
          : undefined
    if (
      pos &&
      (uri !== this.cursor?.uri ||
        pos.line !== this.cursor.range.start.line ||
        pos.character !== this.cursor.range.start.character)
    ) {
      this.cursor = { uri, range: { start: pos, end: pos } }
      this.broadcast('changedCursorLocation', this.cursor)
    }
  }
  fromLean(method, params) {
    if (method !== diag && method !== progress) return
    const doc = this.documents.get(params.uri ?? params.textDocument?.uri)
    const version = params.version ?? params.textDocument?.version
    if (!doc || (version != null && version !== doc.version)) return
    if (method === diag && params.isIncremental && doc[diag]?.version === params.version) {
      params = { ...params, diagnostics: [...doc[diag].diagnostics, ...params.diagnostics] }
    }
    doc[method] = params
    this.broadcast('gotServerNotification', method, params)
  }
  open() {
    this.listening ??= this.listen().catch((error) => {
      this.listening = undefined
      throw error
    })
    return this.listening
  }
  suggestionReviewUrl() {
    return `http://${this.host}/review#key=${this.reviewToken}`
  }
  async openBrowser(uri) {
    const answer = await this.transport.editor('window/showDocument', {
      uri,
      external: true,
      takeFocus: true,
    })
    if (!answer?.success) throw new Error('Zed could not open the browser.')
  }
  async currentGoals(signal) {
    const cursor = this.cursor
    const doc = this.documents.get(cursor?.uri)
    if (!doc) return
    const version = doc.version
    const target = { textDocument: { uri: cursor.uri }, position: cursor.range.start }
    const result = await this.transport.lean('$/lean/plainGoal', target, signal)
    if (cursor !== this.cursor || doc !== this.documents.get(cursor.uri) || version !== doc.version)
      throw new Error('The Lean cursor or buffer changed. Try again.')
    return { target, goals: result?.goals ?? [] }
  }
  async compareTactic(signal) {
    const cursor = this.cursor
    const doc = this.documents.get(cursor?.uri)
    if (!doc) throw new Error('Move the cursor onto a Lean tactic.')
    const textDocument = { uri: cursor.uri, version: doc.version }
    const range = await this.transport.lean('lean4mz/tacticRange', {
      textDocument, position: cursor.range.start,
    }, signal)
    if (!range) throw new Error('Move the cursor onto a Lean tactic.')
    const [before, after] = await Promise.all([range.start, range.end].map((position) =>
      this.transport.lean('$/lean/plainGoal', { textDocument: { uri: cursor.uri }, position }, signal),
    ))
    if (this.cursor !== cursor || this.documents.get(cursor.uri) !== doc ||
        textDocument.version !== doc.version)
      throw new Error('The Lean cursor or buffer changed. Compare again.')
    if (!before || !after) throw new Error('Lean has not reported goals for both ends of this tactic.')
    return { before: before.goals, after: after.goals, line: range.start.line + 1 }
  }
  async loogleUrl(selection, signal) {
    const url = new URL('/loogle', await this.open())
    // Search still works when the cursor has no goal or elaboration is pending.
    const timeout = AbortSignal.timeout(2500)
    const goal = await this.currentGoals(signal ? AbortSignal.any([signal, timeout]) : timeout)
      .catch(() => undefined)
    signal?.throwIfAborted()
    const query = loogleQuery(goal?.goals[0], selection)
    if (query && query.length <= MAX_QUERY_LENGTH) url.hash = new URLSearchParams({ q: query })
    return url.href
  }
  async listen() {
    const server = (this.server = http.createServer(async (req, res) => {
      const path = req.url.split('?', 1)[0]
      const asset = assets.get(path)
      if (req.headers.host !== this.host || req.method !== 'GET' || !asset) {
        res.writeHead(404).end()
        return
      }
      try {
        const body = await readFile(asset)
        res
          .writeHead(200, {
            'Content-Type': types[asset.pathname.split('.').at(-1)],
            'Cache-Control': 'no-store',
            'Referrer-Policy': 'no-referrer',
            'X-Content-Type-Options': 'nosniff',
            'Content-Security-Policy': path === '/loogle'
              ? "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; img-src data:; connect-src https://loogle.lean-lang.org; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
              : `default-src 'none'; script-src 'self' blob: 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; connect-src 'self' ws://${this.host}; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`,
          })
          .end(body)
      } catch {
        res.writeHead(500).end()
      }
    }))
    const sockets = new WebSocketServer({ noServer: true, maxPayload: 4 * 1024 * 1024 })
    server.on('upgrade', (req, socket, head) => {
      if (
        req.headers.host !== this.host ||
        req.headers.origin !== 'http://' + this.host ||
        (req.url !== '/session/' + this.token && req.url !== '/review/' + this.reviewToken)
      ) {
        socket.destroy()
        return
      }
      sockets.handleUpgrade(req, socket, head, (ws) =>
        this.connect(ws, req.url === '/review/' + this.reviewToken),
      )
    })
    await new Promise((resolve, reject) => {
      server.once('error', reject)
      server.listen(0, '127.0.0.1', resolve)
    })
    this.host = '127.0.0.1:' + server.address().port
    return 'http://' + this.host + '/#' + this.token
  }
  connect(ws, reviewOnly) {
    const clients = reviewOnly ? this.reviewClients : this.clients
    clients.add(ws)
    const review = reviewOnly ? new SuggestionReview(this.documents, this.transport) : null
    const sessions = new Map()
    const requests = new Map()
    const send = (data) => {
      if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(data))
    }
    if (!reviewOnly) send({
      method: 'ready',
      args: [
        this.init,
        this.cursor,
        [...this.documents.values()].flatMap((doc) =>
          [diag, progress].filter((method) => doc[method]).map((method) => [method, doc[method]]),
        ),
      ],
    })
    const keepalive = setInterval(() => {
      for (const [sessionId, uri] of sessions)
        void this.transport.notify('$/lean/rpc/keepAlive', { uri, sessionId })
    }, 10000)
    ws.on('error', () => ws.terminate())
    ws.on('close', () => {
      clearInterval(keepalive)
      clients.delete(ws)
      for (const controller of requests.values()) controller.abort()
      sessions.clear()
    })
    ws.on('message', async (bytes) => {
      let msg
      try {
        msg = JSON.parse(bytes)
      } catch {
        ws.close(1007)
        return
      }
      if (!msg || typeof msg !== 'object') {
        ws.close(1008)
        return
      }
      if (msg.cancel !== undefined) {
        requests.get(msg.cancel)?.abort()
        return
      }
      const { id, method, args } = msg
      if (!Number.isSafeInteger(id) || !Array.isArray(args) || requests.has(id)) {
        ws.close(1008)
        return
      }
      const controller = new AbortController()
      requests.set(id, controller)
      try {
        const result = review
          ? await review.invoke(method, args, controller.signal)
          : await this.invoke(method, args, sessions, controller.signal)
        send({ id, result: result ?? null })
      } catch (error) {
        send({ id, error: { code: error.code ?? -32603, message: error.message, data: error.data } })
      } finally {
        requests.delete(id)
      }
    })
  }
  async invoke(method, args, sessions, signal) {
    const [uri, name, params] = args
    const requireOpen = (uri) => {
      if (!this.documents.has(uri)) throw new Error('Lean document is closed.')
    }
    switch (method) {
      case 'compareTactic':
        return this.compareTactic(signal)
      case 'unfinishedProofs':
        return unfinishedProofs(this.documents, this.rootUri, this.transport, signal)
      case 'jumpToUnfinishedProof': {
        const [entry] = args
        const doc = this.documents.get(entry?.uri)
        const warning = sorryWarnings(doc?.[diag]?.diagnostics)
        if (!doc || doc.version !== entry.version ||
            !warning.some(({ range }) => range.start.line === entry.warningStart?.line &&
              range.start.character === entry.warningStart?.character))
          throw new Error('This declaration has changed. Refresh the unfinished proofs list.')
        const reply = await this.transport.editor('window/showDocument', {
          uri: entry.uri, external: false, takeFocus: true, selection: entry.range,
        })
        if (!reply?.success) throw new Error('Zed could not open the declaration.')
        return
      }
      case 'openLoogle': {
        const [selection] = args
        const url = await this.loogleUrl(typeof selection === 'string' ? selection : '', signal)
        return this.openBrowser(url)
      }
      case 'insertGoalComment': {
        const snapshot = await this.currentGoals(signal)
        if (!snapshot) throw new Error('Move the cursor into a Lean file first.')
        const { target, goals } = snapshot
        if (!goals.length) throw new Error('No proof goal at the Lean cursor.')
        const comment = goals
          .join('\n\n')
          .split('\n')
          .map((line) => (line ? '-- ' + line : '--'))
          .join('\n')
        return this.invoke('insertText', [comment, 'above', target], sessions, signal)
      }
      case 'restartFile':
        requireOpen(uri)
        return this.transport.lean(
          'workspace/executeCommand',
          { command: 'lean4mz.restartFile', arguments: [uri] },
          signal,
        )
      case 'createRpcSession': {
        requireOpen(uri)
        const { sessionId } = await this.transport.lean('$/lean/rpc/connect', { uri }, signal)
        sessions.set(sessionId, uri)
        return sessionId
      }
      case 'closeRpcSession':
        sessions.delete(args[0])
        return
      case 'sendClientRequest':
        requireOpen(uri)
        if (
          params.textDocument?.uri !== uri ||
          !['$/lean/plainGoal', '$/lean/plainTermGoal', '$/lean/rpc/call'].includes(name) ||
          (name === '$/lean/rpc/call' && sessions.get(params.sessionId) !== uri)
        )
          throw new Error('Invalid Lean RPC request')
        if (name === '$/lean/rpc/call' && params.method === 'Lean.Widget.highlightMatches' &&
            typeof params.params?.query === 'string' && params.params.query.trim()) {
          const result = await this.transport.lean(name, params, signal)
          const { message, references } = filterTraceMatches(result)
          if (references.length)
            await this.transport.notify('$/lean/rpc/release', { uri, sessionId: params.sessionId, refs: references })
          return message
        }
        return this.transport.lean(name, params, signal)
      case 'sendClientNotification':
        if (
          name !== '$/lean/rpc/release' ||
          params.uri !== uri ||
          sessions.get(params.sessionId) !== uri
        )
          return
        return this.transport.notify(name, params)
      case 'showDocument': {
        const [show] = args
        if (new URL(show.uri).protocol !== 'file:') throw new Error('Expected a Lean source file')
        return this.transport.editor('window/showDocument', { ...show, external: false })
      }
      case 'applyEdit': {
        const [edit] = args
        for (const uri of Object.keys(edit.changes ?? {})) requireOpen(uri)
        for (const change of edit.documentChanges ?? []) {
          if (change.kind || !Array.isArray(change.edits)) throw new Error('Expected a text edit')
          requireOpen(change.textDocument?.uri)
        }
        const reply = await this.transport.editor('workspace/applyEdit', { edit })
        if (!reply.applied) throw new Error(reply.failureReason ?? 'Zed declined the edit')
        return
      }
      case 'insertText': {
        const [text, kind, target] = args
        const uri = target?.textDocument?.uri ?? this.cursor?.uri
        const pos = target?.position ?? this.cursor?.range.start
        requireOpen(uri)
        if (!pos) throw new Error('Move the cursor into a Lean file first')
        const at = kind === 'above' ? { line: pos.line, character: 0 } : pos
        return this.invoke(
          'applyEdit',
          [
            {
              documentChanges: [
                {
                  textDocument: { uri, version: this.documents.get(uri).version },
                  edits: [
                    { range: { start: at, end: at }, newText: kind === 'above' ? text + '\n' : text },
                  ],
                },
              ],
            },
          ],
          sessions,
          signal,
        )
      }
      default:
        throw new Error('Unsupported editor operation: ' + method)
    }
  }
  close() {
    for (const ws of this.clients) ws.terminate()
    for (const ws of this.reviewClients) ws.terminate()
    this.server?.close()
  }
}
