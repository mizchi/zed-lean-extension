const endpoint = 'https://loogle.lean-lang.org/json'
const docs = 'https://leanprover-community.github.io/mathlib4_docs/'
const form = document.querySelector('form')
const input = document.getElementById('query')
const search = form.querySelector('button')
const status = document.getElementById('status')
const results = document.getElementById('results')
const prefill = new URLSearchParams(location.hash.slice(1)).get('q') ?? ''
if (prefill.length <= input.maxLength) input.value = prefill
window.addEventListener('hashchange', () => location.reload())

function renderResult({ name, type, module }) {
  const item = document.createElement('li')
  const title = document.createElement('div')
  title.className = 'result-title'
  const link = document.createElement('a')
  const modulePath = module.split('.').map(encodeURIComponent).join('/')
  link.href = docs + modulePath + '.html#' + encodeURIComponent(name)
  link.textContent = name
  link.target = '_blank'
  link.rel = 'noreferrer'
  const copy = document.createElement('button')
  copy.type = 'button'
  copy.textContent = 'Copy name'
  copy.setAttribute('aria-label', 'Copy ' + name)
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(name)
      status.textContent = 'Copied ' + name + '.'
    } catch {
      status.textContent = 'Could not copy ' + name + '.'
    }
  })
  title.append(link, copy)
  const source = document.createElement('p')
  source.className = 'module'
  source.textContent = module
  const signature = document.createElement('pre')
  signature.textContent = type.trim()
  item.append(title, source, signature)
  return item
}

function isHit(hit) {
  return typeof hit?.name === 'string' && typeof hit?.type === 'string' &&
    typeof hit?.module === 'string'
}

form.addEventListener('submit', async (event) => {
  event.preventDefault()
  const query = input.value.trim()
  if (search.disabled) return
  if (!query) {
    status.textContent = 'Enter a search query.'
    return
  }
  search.disabled = true
  status.textContent = 'Searching Loogle…'
  results.replaceChildren()
  const url = new URL(endpoint)
  url.searchParams.set('q', query)
  try {
    const response = await fetch(url, {
      credentials: 'omit',
      redirect: 'error',
      signal: AbortSignal.timeout(30000),
    })
    if (!response.ok) throw new Error()
    const data = await response.json()
    if (typeof data?.error === 'string') {
      status.textContent = data.error
      return
    }
    if (!Array.isArray(data?.hits) || !data.hits.every(isHit)) throw new Error()
    const hits = data.hits
    results.append(...hits.map(renderResult))
    status.textContent = hits.length
      ? hits.length + (hits.length === 1 ? ' result' : ' results')
      : 'No results.'
  } catch {
    status.textContent = 'Loogle is unavailable. Try again.'
  } finally {
    search.disabled = false
  }
})
