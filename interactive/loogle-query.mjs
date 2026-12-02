export const MAX_QUERY_LENGTH = 1500

// Match qualified names and literals as units so a local x doesn't rewrite Foo.x or "x".
const token = /"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)'|\??(?:«[^»]+»|[\p{L}_][\p{L}\p{M}\p{N}_'!?✝]*)(?:\.(?:«[^»]+»|[\p{L}_][\p{L}\p{M}\p{N}_'!?✝]*))*/gu

export function loogleQuery(goal, selection = '') {
  const target = goal?.match(/^⊢[ \t]+([\s\S]*)/m)
  const query = selection.trim() || (target ? '⊢ ' + target[1].trim() : '')
  if (!query) return ''
  const context = target ? goal.slice(0, target.index) : ''
  const locals = new Set()
  for (const [, names] of context.matchAll(/^(\S[^\n]*?) : /gm)) {
    for (const name of names.split(/\s+/)) {
      if (/^[\p{L}_][\p{L}\p{N}\p{M}_']*$/u.test(name)) locals.add(name)
    }
  }
  return query.replace(/\s*\r?\n\s*/g, ' ').replace(token, (word) =>
    locals.has(word) ? '?' + word : word,
  )
}
