// Exercise the files that end users extract, including the native binary and browser assets.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const runtime = path.resolve(process.env.LEAN_INFOVIEW_RUNTIME)
const proxy = path.join(runtime, process.platform === 'win32' ? 'lean-proxy.exe' : 'lean-proxy')
const dir = await mkdtemp(path.join(tmpdir(), 'lean-runtime-'))
try {
  const result = spawnSync(process.execPath, [
    path.join(runtime, 'interactive/host.mjs'), proxy, '--goals-file', path.join(dir, 'InfoView.md'),
    '--', process.execPath, '-e', 'process.exit(0)',
  ], { cwd: dir, input: '', encoding: 'utf8', timeout: 15000 })
  if (result.error) throw result.error
  assert.equal(result.status, 0, result.stderr)

  const { InteractiveView } = await import(pathToFileURL(path.join(runtime, 'interactive/view.mjs')))
  const view = new InteractiveView({})
  try {
    const url = await view.open()
    for (const asset of ['/', '/client.js', '/proof-tools.js', '/loogle', '/loogle.js', '/index.production.min.js', '/index.css', '/codicon.ttf']) {
      const response = await fetch(new URL(asset, url))
      assert.equal(response.status, 200, asset)
      assert.ok((await response.arrayBuffer()).byteLength > 0, asset)
    }
  } finally {
    view.close()
  }
} finally {
  await rm(dir, { recursive: true, force: true })
}
