const status = document.getElementById('status')
const list = document.getElementById('suggestions')
const link = new URLSearchParams(location.hash.slice(1))
const key = link.get('key')
window.addEventListener('hashchange', () => location.reload())

if (/^[a-f0-9]{64}$/.test(key ?? '')) {
  const socket = new WebSocket('ws://' + location.host + '/review/' + key)
  const pending = new Map()
  let nextId = 0
  function call(method, args) {
    return new Promise((resolve, reject) => {
      if (socket.readyState !== WebSocket.OPEN) {
        reject(new Error('Disconnected. Open the suggestion again from InfoView.'))
        return
      }
      const id = ++nextId
      pending.set(id, { resolve, reject })
      socket.send(JSON.stringify({ id, method, args }))
    })
  }
  socket.onmessage = ({ data }) => {
    const { id, result, error } = JSON.parse(data)
    const request = pending.get(id)
    if (!request) return
    pending.delete(id)
    if (error) request.reject(new Error(error.message))
    else request.resolve(result)
  }
  socket.onclose = () => {
    const error = new Error('Disconnected. Open the suggestion again from InfoView.')
    for (const { reject } of pending.values()) reject(error)
    pending.clear()
    for (const button of list.querySelectorAll('button')) button.disabled = true
    status.textContent = error.message
  }
  socket.onopen = async () => {
    try {
      const { location, replacements } = await call('loadSuggestions', [{
        document: link.get('document'),
        version: Number(link.get('version')),
        line: Number(link.get('line')),
        character: Number(link.get('character')),
      }])
      status.textContent = replacements.length
        ? 'Choose an edit to apply in ' + location + '.'
        : 'No current Lean suggestions at this location.'
      for (const [index, text] of replacements.entries()) {
        const item = document.createElement('li')
        const replacement = document.createElement('pre')
        replacement.textContent = text.join('\n')
        const button = document.createElement('button')
        button.type = 'button'
        button.textContent = 'Apply suggestion'
        button.addEventListener('click', async () => {
          for (const other of list.querySelectorAll('button')) other.disabled = true
          try {
            await call('applySuggestion', [index])
            status.textContent = 'Applied suggestion in Zed.'
          } catch (error) {
            status.textContent = error.message
          }
        })
        item.append(replacement, button)
        list.append(item)
      }
    } catch (error) {
      status.textContent = error.message
    }
  }
} else {
  status.textContent = 'Open a suggestion link from the Markdown InfoView.'
}
