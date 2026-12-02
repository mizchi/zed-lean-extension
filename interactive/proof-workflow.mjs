import path from 'node:path'
import { fileURLToPath } from 'node:url'

const comparePosition = (left, right) => left.line - right.line || left.character - right.character

function declarationAt(symbols, position) {
  for (const symbol of symbols) {
    const range = symbol.range ?? symbol.location?.range
    if (range && comparePosition(range.start, position) <= 0 &&
        comparePosition(position, range.end) < 0)
      return declarationAt(symbol.children ?? [], position) ?? symbol
  }
}

function displayPath(uri, rootUri) {
  const file = fileURLToPath(uri)
  if (rootUri?.startsWith('file:')) {
    const relative = path.relative(fileURLToPath(rootUri), file)
    if (relative && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative))
      return relative
  }
  return path.basename(file)
}

export function sorryWarnings(diagnostics) {
  return (diagnostics ?? []).filter(({ severity, message, range }) =>
    severity === 2 && range?.start && /^(?:⚠️ )?declaration uses [\x60'‘]sorry[\x60'’]/.test(message),
  )
}

export async function unfinishedProofs(documents, rootUri, transport, signal) {
  const perFile = await Promise.all([...documents].map(async ([uri, doc]) => {
    if (!uri.startsWith('file:')) return []
    const warnings = sorryWarnings(doc['textDocument/publishDiagnostics']?.diagnostics)
    if (!warnings.length) return []
    const version = doc.version
    const symbols = await transport.lean('textDocument/documentSymbol', { textDocument: { uri } }, signal)
      .catch(() => [])
    if (documents.get(uri) !== doc || doc.version !== version) return []
    const file = displayPath(uri, rootUri)
    return warnings.map(({ range }) => {
      const symbol = declarationAt(symbols ?? [], range.start)
      return {
        uri, file, version, name: symbol?.name ?? 'Anonymous declaration',
        warningStart: range.start, range: symbol?.selectionRange ?? range,
      }
    })
  }))
  return perFile.flat().sort((a, b) =>
    a.file.localeCompare(b.file) || comparePosition(a.range.start, b.range.start),
  )
}
