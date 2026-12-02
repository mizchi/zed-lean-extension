const stale = () => new Error('This suggestion is stale. Open it again from InfoView.')

export class SuggestionReview {
  constructor(documents, transport) {
    this.documents = documents
    this.transport = transport
    this.opened = null
  }

  async invoke(method, args, signal) {
    if (method === 'loadSuggestions') return this.load(args[0], signal)
    if (method === 'applySuggestion') return this.apply(args[0], signal)
    throw new Error('Unsupported suggestion operation.')
  }

  async load(target, signal) {
    const { document, version, line, character } = target ?? {}
    this.opened = null
    if (
      typeof document !== 'string' ||
      ![version, line, character].every((value) => Number.isSafeInteger(value) && value >= 0)
    )
      throw stale()
    const entry = [...this.documents].find(([, doc]) => doc.reviewId === document)
    if (!entry || entry[1].version !== version) throw stale()
    const [uri, doc] = entry
    const position = { line, character }
    const actions = await this.transport.lean(
      'textDocument/codeAction',
      {
        textDocument: { uri },
        range: { start: position, end: position },
        context: { diagnostics: [], only: ['quickfix'] },
      },
      signal,
    )
    if (signal.aborted || this.documents.get(uri) !== doc || doc.version !== version) throw stale()
    const suggestions = (Array.isArray(actions) ? actions : []).filter((action) => {
      const changes = action.edit?.documentChanges
      return (
        /^Try (this|these):/i.test(action.title) &&
        !action.command &&
        !action.disabled &&
        !action.edit?.changes &&
        changes?.length === 1 &&
        changes[0].textDocument?.uri === uri &&
        changes[0].textDocument.version === version &&
        changes[0].edits?.length > 0
      )
    })
    this.opened = { uri, doc, version, suggestions }
    return {
      location: `${this.fileName(uri)}:${line + 1}`,
      replacements: suggestions.map(({ edit }) =>
        edit.documentChanges[0].edits.map(({ newText }) => newText),
      ),
    }
  }

  fileName(uri) {
    return decodeURIComponent(new URL(uri).pathname.split('/').at(-1))
  }

  async apply(index, signal) {
    const opened = this.opened
    if (
      !opened ||
      signal.aborted ||
      this.documents.get(opened.uri) !== opened.doc ||
      opened.doc.version !== opened.version
    )
      throw stale()
    const suggestion = Number.isSafeInteger(index) && opened.suggestions[index]
    if (!suggestion) throw new Error('Choose a Lean suggestion to apply.')
    this.opened = null
    const response = await this.transport.editor('workspace/applyEdit', {
      label: suggestion.title,
      edit: suggestion.edit,
    })
    if (!response?.applied) throw new Error(response?.failureReason ?? 'Zed declined the edit.')
  }
}
