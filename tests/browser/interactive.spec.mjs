import { test, expect } from '@playwright/test'
import { execFileSync, spawn } from 'node:child_process'
import { mkdir, readFile, copyFile, writeFile } from 'node:fs/promises'
import { once } from 'node:events'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import rpc from 'vscode-jsonrpc/node.js'

const root = fileURLToPath(new URL('../../', import.meta.url))
const openCommand = 'Lean 4: Open Interactive InfoView'

test('inspect a subexpression, expand a trace, and interact with a Lean widget', async ({ page }, testInfo) => {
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
  const body = await readFile(new URL('Demo.lean', import.meta.url), 'utf8')
  await copyFile(path.join(root, 'lean-toolchain'), path.join(cwd, 'lean-toolchain'))
  await writeFile(source, '-- saved buffer\n')
  const proxy = path.join(
    root,
    'target',
    'release',
    process.platform === 'win32' ? 'lean-proxy.exe' : 'lean-proxy',
  )
  const library = path.join(root, 'tests/browser/.lake/packages/proofwidgets')
  await writeFile(
    path.join(cwd, 'lakefile.toml'),
    `name = "Preview"\n[[require]]\nname = "proofwidgets"\npath = ${JSON.stringify(library)}\n`,
  )
  execFileSync('lake', ['update'], { cwd, stdio: 'pipe' })
  const child = spawn(
    process.execPath,
    [
      path.join(root, 'interactive/host.mjs'),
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
  conn.onRequest('window/showDocument', (params) => {
    if (params.external) preview = params.uri
    return { success: true }
  })
  child.stdout.once('end', () => conn.dispose())
  conn.listen()
  const closed = once(child, 'exit')
  const move = (text, content = body) =>
    conn.sendRequest('textDocument/documentHighlight', {
      textDocument: { uri },
      position: { line: content.split('\n').findIndex((line) => line.includes(text)), character: 2 },
    })
  try {
    const init = await conn.sendRequest('initialize', {
      processId: process.pid,
      rootUri: pathToFileURL(cwd).href,
      capabilities: { window: { showDocument: { support: true } } },
    })
    expect(init.capabilities.executeCommandProvider.commands).toContain(openCommand)
    await conn.sendNotification('initialized', {})
    await conn.sendNotification('textDocument/didOpen', {
      textDocument: { uri, languageId: 'lean4', version: 1, text: body },
    })
    await move('  rfl')
    await conn.sendRequest('workspace/executeCommand', { command: openCommand })
    await page.goto(preview)
    const variable = page.getByText('n', { exact: true }).last()
    await variable.hover({ timeout: 12000 })
    await expect(page.locator('.tooltip-code-content')).toContainText('Nat')
    expect(methods).toContain('Lean.Widget.InteractiveDiagnostics.infoToInteractive')
    await page.mouse.move(0, 0)
    await page.getByText('All Messages', { exact: false }).first().click()
    const trace = page.getByText('Parent trace', { exact: false }).first()
    await expect(trace).toBeVisible()
    await expect(page.getByText('Expanded trace child', { exact: false })).toHaveCount(0)
    expect(methods).not.toContain('Lean.Widget.lazyTraceChildrenToInteractive')
    await trace.click()
    await expect(page.getByText('Expanded trace child', { exact: false }).first()).toBeVisible()
    expect(methods).toContain('Lean.Widget.lazyTraceChildrenToInteractive')
    await move('#widget counter')
    await page.getByRole('button', { name: 'Count 3' }).click()
    await expect(page.getByRole('button', { name: 'Count 4' })).toBeVisible()
    const edited = body.replace('initial := 3', 'initial := 9')
    await conn.sendNotification('textDocument/didChange', {
      textDocument: { uri, version: 2 },
      contentChanges: [{ text: edited }],
    })
    await expect(page.getByRole('button', { name: /^Count (9|10)$/ })).toBeVisible()
    await move('#html (do', edited)
    await page.getByText('Library widget', { exact: true }).click()
    await expect(page.getByText('ProofWidgets rendered this', { exact: true })).toBeVisible()
    await expect(
      page
        .locator('details')
        .filter({ has: page.getByText('Library widget', { exact: true }) })
        .last(),
    ).toContainText('1 + 3')
    expect(methods).toContain('ProofWidgets.ppExprTagged')
    expect(await readFile(source, 'utf8')).toBe('-- saved buffer\n')
    await page.reload()
    await expect(page.getByText('Library widget', { exact: true })).toBeVisible()
    await page.getByText('All Messages', { exact: false }).first().click()
    await expect(page.getByText('Parent trace', { exact: false }).first()).toBeVisible()
    await conn.sendRequest('shutdown')
    await conn.sendNotification('exit')
  } catch (error) {
    console.error(
      await page
        .locator('body')
        .innerText()
        .catch(() => 'Page closed'),
    )
    throw error
  } finally {
    await page.close()
    child.stdin.end()
    await closed
    conn.dispose()
  }
})
