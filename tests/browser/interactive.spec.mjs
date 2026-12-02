import { expect } from '@playwright/test'
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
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
