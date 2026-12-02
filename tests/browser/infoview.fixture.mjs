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
    conn.onRequest('workspace/applyEdit', ({ edit }) => {
      edits.push(edit)
      return { applied: true }
    })
    conn.onRequest('window/showDocument', (params) => {
      if (params.external) preview = params.uri
      return { success: true }
    })
    child.stdout.once('end', () => conn.dispose())
    conn.listen()
    const closed = once(child, 'exit')
    let version = 1
    async function openAt(marker, command = openCommand) {
      expect(commands).toContain(command)
      const lines = body.split('\n')
      const line = lines.findIndex((text) => text.includes(marker))
      expect(line, `Missing cursor marker: ${marker}`).toBeGreaterThanOrEqual(0)
      await conn.sendRequest('textDocument/documentHighlight', {
        textDocument: { uri },
        position: { line, character: lines[line].indexOf(marker) },
      })
      await conn.sendRequest('workspace/executeCommand', { command })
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
        openAt, replaceInBuffer, methods, source, cwd, edits,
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
