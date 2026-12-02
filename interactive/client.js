import { renderInfoview } from '@leanprover/infoview'
import { setupProofTools } from './proof-tools.js'

const status = document.getElementById('status')
const goalComment = document.getElementById('insert-goal-comment')
const loogle = document.getElementById('search-loogle')
const view = document.getElementById('view')
const key = location.hash.slice(1)
const socket = new WebSocket('ws://' + location.host + '/session/' + key)
const pending = new Map()
let sequence = 0
function call(method, args, signal) {
  if (socket.readyState !== WebSocket.OPEN || signal?.aborted)
    return Promise.reject(new Error('InfoView disconnected or request cancelled'))
  const id = ++sequence
  return new Promise((resolve, reject) => {
    const cancel = () => {
      if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ cancel: id }))
    }
    signal?.addEventListener('abort', cancel, { once: true })
    pending.set(id, { resolve, reject, cleanup: () => signal?.removeEventListener('abort', cancel) })
    socket.send(JSON.stringify({ id, method, args }))
  })
}
const api = {}
for (const name of [
  'createRpcSession',
  'closeRpcSession',
  'sendClientNotification',
  'showDocument',
  'applyEdit',
  'insertText',
]) {
  api[name] = (...args) => call(name, args)
}
api.sendClientRequest = (uri, method, params, options) =>
  call('sendClientRequest', [uri, method, params], options?.abortSignal)
for (const name of [
  'unsubscribeServerNotifications',
  'subscribeClientNotifications',
  'unsubscribeClientNotifications',
]) {
  api[name] = async () => {}
}
// The renderer subscribes from React effects and can mount after the initial replay.
const latest = new Map()
api.subscribeServerNotifications = async (method) => {
  queueMicrotask(() => {
    for (const params of latest.get(method)?.values() ?? [])
      void ui.gotServerNotification(method, params)
  })
}
async function serverNotification(method, params) {
  if (!latest.has(method)) latest.set(method, new Map())
  latest.get(method).set(params.uri ?? params.textDocument.uri, params)
  await ui.gotServerNotification(method, params)
  if (method === 'textDocument/publishDiagnostics') proofTools.refresh()
}
api.copyToClipboard = (text) => navigator.clipboard.writeText(text)
const stores = { infoview: sessionStorage, workspace: localStorage }
api.readPersistentState = async (container, key) =>
  JSON.parse(stores[container].getItem(key) ?? 'null') ?? undefined
api.savePersistentState = async (container, key, value) =>
  stores[container].setItem(key, JSON.stringify({ value }))
api.deletePersistentState = async (container, key) => stores[container].removeItem(key)
api.saveConfig = async (config) => {
  localStorage.setItem('config', JSON.stringify(config))
  await ui.changedInfoviewConfig(config)
}
api.restartFile = async (uri) => {
  try {
    await call('restartFile', [uri])
    status.hidden = socket.readyState === WebSocket.OPEN
  } catch (error) {
    status.textContent = error.message
    status.hidden = false
  }
}

const ui = renderInfoview(api, view)
const proofTools = setupProofTools(call, (error) => {
  if (socket.readyState !== WebSocket.OPEN) return
  status.textContent = error.message
  status.hidden = false
})
let activeUri
let insertingGoal = false
let openingLoogle = false
function updateToolbar() {
  const disconnected = socket.readyState !== WebSocket.OPEN
  goalComment.disabled = insertingGoal || !activeUri || disconnected
  loogle.disabled = openingLoogle || disconnected
}
goalComment.addEventListener('click', async () => {
  insertingGoal = true
  updateToolbar()
  status.hidden = true
  try {
    await call('insertGoalComment', [])
    status.textContent = 'Inserted goal as comment.'
  } catch (error) {
    if (socket.readyState !== WebSocket.OPEN) return
    status.textContent = error.message
  } finally {
    insertingGoal = false
    updateToolbar()
  }
  status.hidden = false
})

function selectedLeanText() {
  const selection = window.getSelection()
  return selection?.rangeCount && view.contains(selection.getRangeAt(0).commonAncestorContainer)
    ? selection.toString()
    : ''
}
let pointerSelection = ''
loogle.addEventListener('pointerdown', () => {
  pointerSelection = selectedLeanText()
})
loogle.addEventListener('click', async (event) => {
  const selection = selectedLeanText() || (event.detail ? pointerSelection : '')
  openingLoogle = true
  updateToolbar()
  status.hidden = true
  try {
    await call('openLoogle', [selection])
  } catch (error) {
    if (socket.readyState !== WebSocket.OPEN) return
    status.textContent = error.message
    status.hidden = false
  } finally {
    openingLoogle = false
    updateToolbar()
  }
})

let initialized = false
function cursor(loc) {
  activeUri = loc?.uri
  proofTools.cursor(!!activeUri)
  updateToolbar()
  if (!initialized && loc) {
    initialized = true
    return ui.initialize(loc)
  }
  return ui.changedCursorLocation(loc)
}
socket.onmessage = async ({ data }) => {
  const { method, args, id, result, error } = JSON.parse(data)
  if (id !== undefined) {
    const waiter = pending.get(id)
    if (!waiter) return
    pending.delete(id)
    waiter.cleanup()
    if (error) waiter.reject(Object.assign(new Error(error.message), error))
    else waiter.resolve(result)
  } else if (method === 'ready') {
    const [init, loc, notifications] = args
    proofTools.connected(true)
    status.hidden = true
    await ui.serverRestarted(init)
    const config = localStorage.getItem('config')
    if (config) await ui.changedInfoviewConfig(JSON.parse(config))
    await cursor(loc)
    for (const [method, params] of notifications) await serverNotification(method, params)
  } else if (method === 'changedCursorLocation') await cursor(args[0])
  else if (method === 'gotServerNotification') await serverNotification(...args)
  else if (method === 'sentClientNotification') {
    if (args[0] === 'textDocument/didClose') {
      const uri = args[1].textDocument.uri
      for (const cache of latest.values()) cache.delete(uri)
      if (activeUri === uri) await cursor(undefined)
    }
    await ui.sentClientNotification(...args)
    if (args[0] === 'textDocument/didChange' || args[0] === 'textDocument/didClose') {
      if (args[1].textDocument.uri === activeUri) proofTools.cursor(true)
      proofTools.refresh()
    }  }
}
socket.onclose = () => {
  proofTools.connected(false)
  updateToolbar()
  status.hidden = false
  status.textContent = 'Disconnected. Open the interactive InfoView again from Zed.'
  for (const waiter of pending.values()) {
    waiter.cleanup()
    waiter.reject(new Error('InfoView disconnected'))
  }
  pending.clear()
  void ui.serverStopped({ message: 'Lean connection closed', reason: '' })
}
