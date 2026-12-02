// Multiplex browser RPC into the same Lean process as the editor and Markdown preview.
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import rpc from 'vscode-jsonrpc/node.js'
import { InteractiveView } from './view.mjs'

const [program, ...args] = process.argv.slice(2)
const child = spawn(program, args, { stdio: ['pipe', 'pipe', 'inherit'] })
const editor = new rpc.StreamMessageWriter(process.stdout)
const lean = new rpc.StreamMessageWriter(child.stdin)
const pending = new Map()
const prefix = 'zed-lean-view-' + randomUUID() + '-'
let seq = 0
function request(writer, method, params, signal) {
  const id = prefix + ++seq
  return new Promise((resolve, reject) => {
    const cancel = () => {
      pending.delete(id)
      void writer.write({ jsonrpc: '2.0', method: '$/cancelRequest', params: { id } }).catch(() => {})
      finish(null, new Error('Request cancelled'))
    }
    const timer = setTimeout(cancel, 30000)
    const finish = (result, error) => {
      clearTimeout(timer)
      signal?.removeEventListener('abort', cancel)
      if (error) reject(error)
      else resolve(result)
    }
    pending.set(id, finish)
    signal?.addEventListener('abort', cancel, { once: true })
    writer.write({ jsonrpc: '2.0', id, method, params }).catch((error) => {
      pending.delete(id)
      finish(null, error)
    })
  })
}
function handled(message) {
  if (message.method || typeof message.id !== 'string' || !message.id.startsWith(prefix)) return false
  // Keep late replies to timed-out or cancelled browser requests out of Zed's LSP stream.
  const callback = pending.get(message.id)
  pending.delete(message.id)
  callback?.(message.result, message.error)
  return true
}
const view = new InteractiveView({
  lean: (method, params, signal) => request(lean, method, params, signal),
  notify: (method, params) => lean.write({ jsonrpc: '2.0', method, params }),
  editor: (method, params) => request(editor, method, params),
})
const commands = new Map([
  ['Lean 4: Open Interactive InfoView', () => view.open()],
  ['Lean 4: Search Loogle', () => view.loogleUrl()],
])
let initId
let available = false
let suggestionReviewAvailable = false
const input = new rpc.StreamMessageReader(process.stdin)
input.listen((message) => {
  if (handled(message)) return
  const { id, method, params } = message
  if (method === 'initialize') {
    initId = id
    view.rootUri = params.rootUri
    available =
      !args.slice(0, args.indexOf('--')).includes('--no-infoview') &&
      !!params.capabilities?.window?.showDocument?.support
    if (
      available &&
      params.capabilities?.workspace?.applyEdit &&
      params.capabilities?.workspace?.workspaceEdit?.documentChanges
    ) {
      void view.open().then(
        () => {
          suggestionReviewAvailable = true
          params.initializationOptions = {
            ...params.initializationOptions,
            lean4mz: {
              ...params.initializationOptions?.lean4mz,
              suggestionReviewUrl: view.suggestionReviewUrl(),
            },
          }
          return lean.write(message)
        },
        () => lean.write(message),
      )
      return
    }
  }
  const browserCommand = method === 'workspace/executeCommand' && commands.get(params?.command)
  if (browserCommand) {
    const open = async () => {
      if (!available) throw new Error('Opening a browser view is unavailable for this client.')
      await view.openBrowser(await browserCommand())
    }
    open().then(
      () => editor.write({ jsonrpc: '2.0', id, result: null }),
      (e) => editor.write({ jsonrpc: '2.0', id, error: { code: -32803, message: e.message } }),
    )
    return
  }
  if (suggestionReviewAvailable && method === 'textDocument/didOpen')
    params.lean4mzReviewId = randomUUID()
  void lean.write(message)
  if (method) view.fromEditor(method, params)
})
new rpc.StreamMessageReader(child.stdout).listen((message) => {
  if (handled(message)) return
  if (initId !== undefined && message.id === initId && !message.method) {
    initId = undefined
    if (message.result && available) {
      view.init = message.result
      const provider = (message.result.capabilities.executeCommandProvider ??= { commands: [] })
      for (const command of commands.keys())
        if (!provider.commands.includes(command)) provider.commands.push(command)
    }
  }
  if (message.method) view.fromLean(message.method, message.params)
  void editor.write(message)
})
process.stdin.on('end', () => child.stdin.end())
function stop() {
  view.close()
  child.kill()
}
process.on('SIGTERM', stop)
process.on('SIGINT', stop)
child.on('error', (e) => {
  console.error(e.message)
  process.exit(1)
})
child.on('close', (code) => {
  view.close()
  process.exit(code ?? 1)
})
