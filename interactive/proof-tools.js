const compare = document.getElementById('compare-tactic')
const comparison = document.getElementById('tactic-comparison')
const before = document.getElementById('goals-before')
const after = document.getElementById('goals-after')
const unfinished = document.getElementById('unfinished-proofs')
const panel = document.getElementById('unfinished-panel')
const list = document.getElementById('unfinished-list')
const summary = document.getElementById('unfinished-status')
const previous = document.getElementById('unfinished-prev')
const next = document.getElementById('unfinished-next')

function goalLines(goals) {
  return goals.join('\n\n').split('\n')
}

function renderSide(container, lines, other, change) {
  const same = new Set(other)
  const content = document.createDocumentFragment()
  for (const [index, line] of lines.entries()) {
    if (index) content.append('\n')
    if (line && !same.has(line)) {
      const mark = document.createElement(change)
      mark.textContent = line
      content.append(mark)
    } else content.append(line)
  }
  container.replaceChildren(lines.length === 1 && !lines[0] ? 'No goals' : content)
}

export function setupProofTools(call, report) {
  let compared = 0
  let request
  let scheduled
  let entries = []
  let selected = null
  const key = ({ uri, range }) => uri + ':' + range.start.line + ':' + range.start.character

  compare.addEventListener('click', async () => {
    const action = ++compared
    comparison.hidden = true
    compare.disabled = true
    try {
      const { before: oldGoals, after: newGoals, line } = await call('compareTactic', [])
      if (action !== compared) return
      document.getElementById('compared-line').textContent = 'Tactic on line ' + line
      const oldLines = goalLines(oldGoals)
      const newLines = goalLines(newGoals)
      renderSide(before, oldLines, newLines, 'del')
      renderSide(after, newLines, oldLines, 'ins')
      comparison.hidden = false
    } catch (error) {
      if (action === compared) report(error)
    } finally {
      if (action === compared) compare.disabled = false
    }
  })

  function updateSelection() {
    for (const button of list.querySelectorAll('button'))
      button.setAttribute('aria-current', String(button.dataset.entry === selected))
  }

  async function jump(entry) {
    if (!entry) return
    try {
      await call('jumpToUnfinishedProof', [entry])
      selected = key(entry)
      updateSelection()
    } catch (error) {
      summary.textContent = error.message
      refresh()
    }
  }

  function step(direction) {
    if (!entries.length) return
    const index = entries.findIndex((entry) => key(entry) === selected)
    const start = index < 0 && direction < 0 ? 0 : index
    return jump(entries[(start + direction + entries.length) % entries.length])
  }
  previous.addEventListener('click', () => void step(-1))
  next.addEventListener('click', () => void step(1))

  async function load() {
    request?.abort()
    const controller = new AbortController()
    request = controller
    try {
      const loaded = await call('unfinishedProofs', [], controller.signal)
      if (controller.signal.aborted) return
      entries = loaded
      const items = entries.map((entry) => {
        const item = document.createElement('li')
        const button = document.createElement('button')
        button.type = 'button'
        button.textContent = entry.name + ' · ' + entry.file + ':' + (entry.range.start.line + 1)
        button.dataset.entry = key(entry)
        button.addEventListener('click', () => void jump(entry))
        item.append(button)
        return item
      })
      list.replaceChildren(...items)
      updateSelection()
      summary.textContent = entries.length ? '' : 'No unfinished declarations in open files.'
      previous.disabled = next.disabled = !entries.length
    } catch (error) {
      if (!controller.signal.aborted) summary.textContent = error.message
    }
  }
  function refresh() {
    if (panel.hidden) return
    clearTimeout(scheduled)
    scheduled = setTimeout(() => void load(), 100)
  }
  unfinished.addEventListener('click', () => {
    panel.hidden = !panel.hidden
    unfinished.setAttribute('aria-expanded', String(!panel.hidden))
    if (panel.hidden) {
      clearTimeout(scheduled)
      request?.abort()
    } else void load()
  })
  return {
    cursor: (active) => {
      compared++
      comparison.hidden = true
      compare.disabled = !active
    },
    connected: (connected) => {
      unfinished.disabled = !connected
      if (!connected) {
        compared++
        comparison.hidden = true
        compare.disabled = true
        panel.hidden = true
        unfinished.setAttribute('aria-expanded', 'false')
        clearTimeout(scheduled)
        request?.abort()
      }
    },
    refresh,
  }
}
