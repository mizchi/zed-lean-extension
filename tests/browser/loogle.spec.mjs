import { expect } from '@playwright/test'
import { test } from './infoview.fixture.mjs'

const command = 'Lean 4: Search Loogle'
const endpoint = 'https://loogle.lean-lang.org/json?*'
const hit = {
  name: 'Nat.add_zero',
  module: 'Init.Core',
  type: ' (n : ℕ) : n + 0 = n',
}
const addZeroWithLocals = 'example (n : Nat) : n + 0 = n := by\n  simp'

// This proof exists only in Zed's unsaved buffer.
async function openGoal(infoview, openCommand) {
  await infoview.replaceInBuffer('  rfl', '  rfl\n\n' + addZeroWithLocals)
  await infoview.openAt('simp', openCommand)
}

test('reviews a goal-derived Loogle query before searching and links the result', async ({ page, context, infoview }) => {
  const queries = []
  await page.route(endpoint, async (route) => {
    queries.push(new URL(route.request().url()).searchParams.get('q'))
    await route.fulfill({ json: { count: 1, hits: [hit] } })
  })
  await openGoal(infoview, command)
  const query = page.getByRole('searchbox', { name: 'Query' })
  await expect(query).toHaveValue('⊢ ?n + 0 = ?n')
  expect(queries).toEqual([])
  await query.fill('⊢ ?x + 0 = ?x')
  expect(queries).toEqual([])
  await query.press('Enter')
  await expect(page.getByRole('status')).toHaveText('1 result')
  expect(queries).toEqual(['⊢ ?x + 0 = ?x'])
  await expect(page.getByText(hit.type.trim(), { exact: true })).toBeVisible()
  await expect(page.getByText(hit.module, { exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: hit.name })).toHaveAttribute(
    'href', 'https://leanprover-community.github.io/mathlib4_docs/Init/Core.html#Nat.add_zero',
  )
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.getByRole('button', { name: 'Copy Nat.add_zero' }).click()
  await expect(page.getByRole('status')).toHaveText('Copied Nat.add_zero.')
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(hit.name)
})

test('opens a Loogle query for text selected in the browser InfoView', async ({ page, infoview }) => {
  await openGoal(infoview)
  const goal = page.locator('[data-is-goal]').first()
  await expect(goal).toContainText('n + 0 = n')
  await goal.getByText('n', { exact: true }).last().evaluate((element) => {
    const range = document.createRange()
    range.selectNodeContents(element)
    window.getSelection().removeAllRanges()
    window.getSelection().addRange(range)
  })
  await page.getByRole('button', { name: 'Search Loogle' }).click()
  await expect.poll(infoview.browserUrl).toContain('/loogle#')
  await page.goto(infoview.browserUrl())
  await expect(page.getByRole('searchbox', { name: 'Query' })).toHaveValue('?n')
})

test('reports empty results and search failures and lets the user retry', async ({ page, infoview }) => {
  await page.route(endpoint, async (route) => {
    switch (new URL(route.request().url()).searchParams.get('q')) {
      case 'missing':
        return route.fulfill({ json: { count: 0, hits: [] } })
      case '(':
        return route.fulfill({ json: { error: 'unexpected end of input' } })
      case 'busy':
        return route.fulfill({ status: 503 })
      default:
        return route.fulfill({ json: { count: 1, hits: [hit] } })
    }
  })
  await infoview.openAt('#widget counter', command)
  const input = page.getByRole('searchbox', { name: 'Query' })
  const search = page.getByRole('button', { name: 'Search', exact: true })
  await expect(input).toHaveValue('')
  for (const [query, message] of [
    ['missing', 'No results.'],
    ['(', 'unexpected end of input'],
    ['busy', 'Loogle is unavailable. Try again.'],
    ['Nat.add_zero', '1 result'],
  ]) {
    await input.fill(query)
    await search.click()
    await expect(page.getByRole('status')).toHaveText(message)
  }
})
