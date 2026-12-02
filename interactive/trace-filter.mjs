function highlighted(value) {
  return value?.tag?.[0] === 'highlighted' ||
    (value && typeof value === 'object' && Object.values(value).some(highlighted))
}

function collectReferences(value, references) {
  if (!value || typeof value !== 'object') return
  const keys = Object.keys(value)
  if (keys.length === 1 && ['p', '__rpcref'].includes(keys[0]) &&
      typeof value[keys[0]] === 'string') {
    references.push(value)
  } else {
    for (const child of Object.values(value)) collectReferences(child, references)
  }
}

// Lean highlights the matches and unfolds their ancestors. It can return
// unmatched siblings as well, including unopened lazy branches.
export function filterTraceMatches(message) {
  const references = []

  function filter(node) {
    if (node.append) return { append: node.append.map(filter) }
    const trace = node.tag?.[0]?.trace
    if (!trace) return node
    if (!highlighted(node)) {
      collectReferences(node, references)
      return { text: '' }
    }
    const children = []
    for (const child of trace.children.strict ?? []) {
      if (highlighted(child)) children.push(filter(child))
      else collectReferences(child, references)
    }
    collectReferences(trace.children.lazy, references)
    return {
      tag: [{ trace: { ...trace, children: { strict: children } } }, filter(node.tag[1])],
    }
  }

  if (highlighted(message)) return { message: filter(message), references }
  collectReferences(message, references)
  return { message: { text: 'No matching trace entries.' }, references }
}
