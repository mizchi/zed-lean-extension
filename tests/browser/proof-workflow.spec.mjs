import { expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { test } from './infoview.fixture.mjs'

test('Lean exposes versioned Try this edits to the source editor code action menu', async ({ infoview }) => {
  await infoview.replaceInBuffer('  rfl', '  rfl\n\nexample (n : Nat) : n + 0 = n := by\n  simp?\n\nexample (n : Nat) : n + 0 = n := by\n  rw?')
  let simpEdit
  for (const [tactic, editText] of [['simp?', 'simp only [Nat.add_zero]'], ['rw?', 'rw [@Nat.add_eq_left]']]) {
    const getEdit = async () => {
      const actions = await infoview.codeActionsAt(tactic)
      const action = actions.find((action) => action.kind === 'quickfix' &&
        action.edit?.documentChanges?.[0].edits.some((edit) => edit.newText === editText))
      if (tactic === 'simp?' && action) simpEdit = action.edit.documentChanges[0].edits[0]
      return action
    }
    await expect.poll(getEdit).toMatchObject({
      title: expect.stringMatching(/^Try this:/),
      edit: {
        documentChanges: [{
          textDocument: { uri: pathToFileURL(infoview.source).href, version: 2 },
          edits: [expect.objectContaining({ newText: editText })],
        }],
      },
    })
  }
  expect(simpEdit.range.end.character - simpEdit.range.start.character).toBe('simp?'.length)
  await infoview.replaceInBuffer('simp?', simpEdit.newText)
  await expect.poll(async () => {
    const actions = await infoview.codeActionsAt('simp only')
    return actions.some((action) => action.title.startsWith('Try this:'))
  }).toBe(false)
  expect(await readFile(infoview.source, 'utf8')).toBe('-- saved buffer\n')
})

test('compares the goals of the tactic at the cursor, including new cases and hypotheses', async ({ page, infoview }) => {
  await infoview.replaceInBuffer('  rfl', '  rfl\n\ntheorem step (n : Nat) (h : n = 1) : n + 0 = 1 := by\n  simp only [Nat.add_zero] -- selection ends before this comment\n  exact h\n\ntheorem split (xs : List Nat) : xs = xs := by\n  cases xs with\n  | nil => rfl\n  | cons head tail => rfl\n\ntheorem branching (xs : List Nat) : xs = xs := by\n  cases xs\n  · rfl\n  · rfl\n\ntheorem inlineStep (n : Nat) (h : n = 1) : n + 0 = 1 := by simp only [Nat.add_zero]; exact h')
  await infoview.openAt('simp only')
  const compare = page.getByRole('button', { name: 'Compare tactic' })
  const before = page.getByRole('region', { name: 'Before tactic' })
  const after = page.getByRole('region', { name: 'After tactic' })
  await compare.click()
  await expect(before).toContainText('⊢ n + 0 = 1')
  await expect(after).toContainText('⊢ n = 1')
  await expect(after.locator('ins')).toContainText('⊢ n = 1')
  await infoview.moveTo('cases xs with')
  // The first cases command contains complete branch proofs.
  await compare.click()
  await expect(after).toContainText('No goals')
  await infoview.replaceInBuffer('  cases xs\n', '  cases xs -- separate branches\n')
  await infoview.moveTo('cases xs --')
  await compare.click()
  await expect(after).toContainText('case nil')
  await expect(after).toContainText('case cons')
  await expect(after.locator('ins').filter({ hasText: /List Nat/ }).first()).toBeVisible()
  await infoview.moveTo('simp only [Nat.add_zero];')
  await compare.click()
  await expect(before).toContainText('⊢ n + 0 = 1')
  await expect(after).toContainText('⊢ n = 1')
})

test('lists diagnosed unfinished declarations across buffers and jumps in both directions', async ({ page, infoview }) => {
  await infoview.replaceInBuffer('  rfl', '  rfl\n\ntheorem unfinishedAlpha : True := by\n  sorry')
  const other = await infoview.openDocument('Zeta.lean', 'theorem unfinishedZeta : True := by\n  sorry\n')
  await infoview.openAt('rfl')
  await expect.poll(() => [...infoview.diagnostics.values()].filter(({ diagnostics }) =>
    diagnostics.some(({ message }) => message.includes('declaration uses'))).length).toBe(2)
  await page.getByRole('button', { name: 'Unfinished proofs' }).click()
  await expect(page.getByRole('button', { name: /unfinishedAlpha/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /unfinishedZeta/ })).toBeVisible()
  await page.getByRole('button', { name: 'Next unfinished proof' }).click()
  await expect.poll(() => infoview.openedDocuments.at(-1)?.uri).toBe(pathToFileURL(infoview.source).href)
  await page.getByRole('button', { name: 'Next unfinished proof' }).click()
  await expect.poll(() => infoview.openedDocuments.at(-1)?.uri).toBe(other)
  await page.getByRole('button', { name: 'Previous unfinished proof' }).click()
  await expect.poll(() => infoview.openedDocuments.at(-1)?.uri).toBe(pathToFileURL(infoview.source).href)
  await infoview.replaceInBuffer('  sorry', '  trivial')
  await expect(page.getByRole('button', { name: /unfinishedAlpha/ })).toBeHidden()
})

test('filters nested trace output using Lean trace search', async ({ page, infoview }) => {
  await infoview.replaceInBuffer('trace[Meta.debug] "Expanded trace child"', 'trace[Meta.debug] "Expanded trace child"\n    trace[Meta.debug] "Unrelated sibling"')
  await infoview.openAt('rfl')
  await page.getByText('All Messages', { exact: false }).first().click()
  await page.getByTitle('Show search').first().click()
  const query = page.getByPlaceholder('Search')
  await query.fill('Expanded trace child')
  await query.press('Enter')
  await expect(page.getByText('Expanded trace child', { exact: true })).toBeVisible()
  await expect(page.getByText('Unrelated sibling', { exact: true })).toBeHidden()
  await query.fill('nothing with this name')
  await query.press('Enter')
  await expect(page.getByText('No matching trace entries.', { exact: true })).toBeVisible()
  await page.getByTitle('Collapse all').click()
  await page.getByText('Parent trace', { exact: true }).first().click()
  await expect(page.getByText('Unrelated sibling', { exact: true })).toBeVisible()
  expect(infoview.methods).toContain('Lean.Widget.highlightMatches')
})
