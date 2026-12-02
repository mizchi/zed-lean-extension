import { test as base, expect } from '@playwright/test'
import { execFileSync, spawn } from 'node:child_process'
import { mkdir, readFile, copyFile, writeFile } from 'node:fs/promises'
import { once } from 'node:events'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import rpc from 'vscode-jsonrpc/node.js'

const root = fileURLToPath(new URL('../../', import.meta.url))
const openCommand = 'Lean 4: Open Interactive InfoView'

export const test = base.extend({
  infoview: async ({ page }, use, testInfo) => {
    const methods = []
    page.on('websocket', (ws) =>
      ws.on('framesent', (frame) => {
        const message = JSON.parse(frame.payload)
        if (message.method === 'sendClientRequest') methods.push(message.args[2].method)
      }),
    )
    page.on('pageerror', (error) => console.error(error.message))
    page.on('console', (msg) => {
      if (msg.type() === 'error') console.error(msg.text())
    })
    const cwd = testInfo.outputPath('project')
    await mkdir(cwd, { recursive: true })
    const source = path.join(cwd, 'Demo.lean')
    const uri = pathToFileURL(source).href
    let body = await readFile(new URL('Demo.lean', import.meta.url), 'utf8')
    await copyFile(path.join(root, 'lean-toolchain'), path.join(cwd, 'lean-toolchain'))
    await writeFile(source, '-- saved buffer\n')
    const proxy = path.join(
      process.env.LEAN_INFOVIEW_RUNTIME ?? path.join(root, 'target', 'release'),
      process.platform === 'win32' ? 'lean-proxy.exe' : 'lean-proxy',
    )
    const library = path.join(root, 'tests/browser/.lake/packages/proofwidgets')
    await writeFile(
      path.join(cwd, 'lakefile.toml'),
      `name = "Preview"\n[[lean_lib]]\nname = "RestartFixture"\n[[require]]\nname = "proofwidgets"\npath = ${JSON.stringify(library)}\n`,
    )
    execFileSync('lake', ['update'], { cwd, stdio: 'pipe' })
    const child = spawn(
      process.execPath,
      [
        path.join(process.env.LEAN_INFOVIEW_RUNTIME ?? root, 'interactive/host.mjs'),
        proxy,
        '--goals-file',
        path.join(cwd, 'InfoView.md'),
        '--no-auto-open',
        '--',
        'lake',
        'serve',
        '--',
      ],
      { cwd },
    )
    child.stderr.pipe(process.stderr)
    const conn = rpc.createMessageConnection(
      new rpc.StreamMessageReader(child.stdout),
      new rpc.StreamMessageWriter(child.stdin),
    )
    let preview
    let commands
    const edits = []
    const openedDocuments = []
    const diagnostics = new Map()
    conn.onRequest('workspace/applyEdit', ({ edit }) => {
      edits.push(edit)
      return { applied: true }
    })
    conn.onRequest('window/showDocument', (params) => {
      if (params.external) preview = params.uri
      else openedDocuments.push(params)
      return { success: true }
    })
    conn.onNotification('textDocument/publishDiagnostics', (params) => diagnostics.set(params.uri, params))
    child.stdout.once('end', () => conn.dispose())
    conn.listen()
    const closed = once(child, 'exit')
    let version = 1
    function positionAt(marker) {
      const lines = body.split('\n')
      const line = lines.findIndex((text) => text.includes(marker))
      expect(line, `Missing cursor marker: ${marker}`).toBeGreaterThanOrEqual(0)
      return { line, character: lines[line].indexOf(marker) }
    }
    async function moveTo(marker) {
      return conn.sendRequest('textDocument/documentHighlight', {
        textDocument: { uri }, position: positionAt(marker),
      })
    }
    async function execute(command) {
      expect(commands).toContain(command)
      return conn.sendRequest('workspace/executeCommand', { command })
    }
    async function openAt(marker, command = openCommand) {
      await moveTo(marker)
      await execute(command)
      await page.goto(preview)
    }

    async function replaceInBuffer(before, after) {
      expect(body).toContain(before)
      body = body.replace(before, after)
      await conn.sendNotification('textDocument/didChange', {
        textDocument: { uri, version: ++version },
        contentChanges: [{ text: body }],
      })
    }

    try {
      const init = await conn.sendRequest('initialize', {
        processId: process.pid,
        rootUri: pathToFileURL(cwd).href,
        capabilities: {
          window: { showDocument: { support: true } },
          workspace: { applyEdit: true, workspaceEdit: { documentChanges: true } },
        },
      })
      commands = init.capabilities.executeCommandProvider.commands
      await conn.sendNotification('initialized', {})
      await conn.sendNotification('textDocument/didOpen', {
        textDocument: { uri, languageId: 'lean4', version, text: body },
      })
      await use({
        openAt, moveTo, execute, replaceInBuffer, methods, source, cwd, edits, openedDocuments,
        codeActionsAt: async (marker) => {
          const position = positionAt(marker)
          return conn.sendRequest('textDocument/codeAction', {
            textDocument: { uri },
            range: { start: position, end: position },
            context: { diagnostics: diagnostics.get(uri)?.diagnostics ?? [], triggerKind: 1 },
          })
        },
        openDocument: async (name, text) => {
          const file = path.join(cwd, name)
          const extraUri = pathToFileURL(file).href
          await writeFile(file, '-- saved buffer\n')
          await conn.sendNotification('textDocument/didOpen', {
            textDocument: { uri: extraUri, languageId: 'lean4', version: 1, text },
          })
          return extraUri
        },
        diagnostics,
        browserUrl: () => preview,
      })
      await conn.sendRequest('shutdown')
      await conn.sendNotification('exit')
    } finally {
      await page.close()
      child.stdin.end()
      await closed
      conn.dispose()
    }
  },
})
