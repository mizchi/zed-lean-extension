import { expect } from '@playwright/test'
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { test } from './infoview.fixture.mjs'

test('type popup shows the type of a hovered subexpression', async ({ page, infoview }) => {
  await infoview.openAt('rfl')
  const variable = page.locator('[data-is-goal]').getByText('n', { exact: true }).first()
  const popup = page.locator('.tooltip-code-content')
  await expect(variable).toBeVisible({ timeout: 12000 })
  await expect(popup).toBeHidden()
  await variable.hover()
  await expect(popup).toContainText('Nat')
  expect(infoview.methods).toContain('Lean.Widget.InteractiveDiagnostics.infoToInteractive')
  await page.mouse.move(0, 0)
  await expect(popup).toBeHidden()
})

test('inserts the current goal into the unsaved editor buffer as a comment', async ({ page, infoview }) => {
  await infoview.openAt('rfl')
  await expect(page.locator('[data-is-goal]').first()).toBeVisible({ timeout: 12000 })
  const insert = page.getByRole('button', { name: 'Insert goal as comment' })
  await expect(insert).toBeEnabled({ timeout: 2000 })
  await insert.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('status')).toHaveText('Inserted goal as comment.')
  const demo = await readFile(new URL('Demo.lean', import.meta.url), 'utf8')
  const line = demo.split('\n').findIndex((text) => text.includes('rfl'))
  const at = { line, character: 0 }
  expect(infoview.edits).toEqual([{
    documentChanges: [{
      textDocument: { uri: pathToFileURL(infoview.source).href, version: 1 },
      edits: [{ range: { start: at, end: at }, newText: '-- n : Nat\n-- ⊢ n = n\n' }],
    }],
  }])
  expect(await readFile(infoview.source, 'utf8')).toBe('-- saved buffer\n')

  await infoview.openAt('#widget counter')
  await insert.click()
  await expect(page.getByRole('status')).toHaveText('No proof goal at the Lean cursor.')
  expect(infoview.edits).toHaveLength(1)
})

test('lazy trace fetches children on expansion and hides them on collapse', async ({ page, infoview }) => {
  await infoview.openAt('rfl')
  await page.getByText('All Messages', { exact: false }).first().click()
  const parent = page.getByText('Parent trace', { exact: false }).first()
  const child = page.getByText('Expanded trace child', { exact: false }).first()
  const fetchChildren = 'Lean.Widget.lazyTraceChildrenToInteractive'
  await expect(parent).toBeVisible()
  await expect(child).toBeHidden()
  expect(infoview.methods).not.toContain(fetchChildren)
  await parent.click()
  await expect(child).toBeVisible()
  expect(infoview.methods).toContain(fetchChildren)
  await parent.click()
  await expect(child).toBeHidden()
  await page.reload()
  await page.getByText('All Messages', { exact: false }).first().click()
  await expect(parent).toBeVisible()
})

test('reviews and applies the original Lean edit from a Markdown suggestion link', async ({ page, infoview }) => {
  await infoview.replaceInBuffer('  rfl', '  rfl\n\nexample (n : Nat) : n + 0 = n := by\n  simp?')
  await infoview.openAt('simp?')
  const markdown = path.join(infoview.cwd, 'InfoView.md')
  const link = async () => {
    const contents = await readFile(markdown, 'utf8').catch(() => '')
    return contents.match(/\[Review Lean suggestions\]\(([^)]+)\)/)?.[1] ?? ''
  }
  await expect.poll(link).toContain('/review#')
  const reviewUrl = await link()
  const normalToken = new URL(page.url()).hash.slice(1)
  expect(reviewUrl).not.toContain(normalToken)
  await page.goto(reviewUrl)
  const apply = page.getByRole('button', { name: 'Apply suggestion' }).first()
  await expect(apply).toBeEnabled()
  await expect(page.getByText(/simp only \[Nat\.add_zero\]/).first()).toBeVisible()
  expect(infoview.edits).toEqual([])
  const denied = await page.evaluate(() => new Promise((resolve, reject) => {
    const key = new URLSearchParams(location.hash.slice(1)).get('key')
    const socket = new WebSocket('ws://' + location.host + '/review/' + key)
    socket.onerror = reject
    socket.onopen = () => socket.send(JSON.stringify({ id: 1, method: 'insertGoalComment', args: [] }))
    socket.onmessage = ({ data }) => {
      socket.close()
      resolve(JSON.parse(data).error?.message)
    }
  }))
  expect(denied).toBe('Unsupported suggestion operation.')

  await infoview.replaceInBuffer('  simp?', '  simp?\n-- changed while reviewing')
  await apply.click()
  await expect(page.getByRole('status')).toHaveText(/stale/i)
  expect(infoview.edits).toEqual([])
  await expect.poll(link).not.toBe(reviewUrl)
  await expect.poll(link).toContain('/review#')
  await page.goto(await link())
  await page.getByRole('button', { name: 'Apply suggestion' }).first().click()
  await expect(page.getByRole('status')).toHaveText('Applied suggestion in Zed.')
  expect(infoview.edits).toEqual([{
    documentChanges: [{
      textDocument: { uri: pathToFileURL(infoview.source).href, version: 3 },
      edits: [expect.objectContaining({ newText: 'simp only [Nat.add_zero]' })],
    }],
  }])
  expect(await readFile(infoview.source, 'utf8')).toBe('-- saved buffer\n')
})

test('ProofWidgets counter receives unsaved props and responds to clicks', async ({ page, infoview }) => {
  await infoview.openAt('#widget counter')
  await expect(page.getByRole('button', { name: 'Count 3', exact: true })).toBeVisible()
  await infoview.replaceInBuffer('initial := 3', 'initial := 9')
  await page.getByRole('button', { name: 'Count 9', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Count 10', exact: true })).toBeVisible()
  expect(await readFile(infoview.source, 'utf8')).toBe('-- saved buffer\n')
})

test('ProofWidgets HTML renders an expression returned by Lean RPC', async ({ page, infoview }) => {
  await infoview.openAt('#html (do')
  const summary = page.getByText('Library widget', { exact: true })
  await summary.click()
  await expect(page.getByText('ProofWidgets rendered this', { exact: true })).toBeVisible()
  await expect(page.locator('details').filter({ has: summary }).last()).toContainText('1 + 3')
  expect(infoview.methods).toContain('ProofWidgets.ppExprTagged')
  await page.reload()
  await expect(summary).toBeVisible()
})

test('Restart File recovers a failed import and preserves the unsaved buffer', async ({ page, infoview }) => {
  await infoview.replaceInBuffer('import Lean.Widget.Commands', 'import RestartFixture\nimport Lean.Widget.Commands')
  await infoview.replaceInBuffer(
    'import ProofWidgets.Component.HtmlDisplay',
    'import ProofWidgets.Component.HtmlDisplay\n\n#eval restartValue + 7',
  )
  await infoview.openAt('#eval restartValue')
  const restart = page.getByRole('button', { name: 'Restart File', exact: true })
  await expect(restart).toBeVisible({ timeout: 15000 })
  const url = page.url()
  await writeFile(path.join(infoview.cwd, 'RestartFixture.lean'), 'def restartValue : Nat := 35\n')
  await restart.click()
  await expect(page.getByText('42', { exact: true }).first()).toBeVisible({ timeout: 15000 })
  expect(page.url()).toBe(url)
  expect(await readFile(infoview.source, 'utf8')).toBe('-- saved buffer\n')
})
