import { app, BrowserWindow, dialog, ipcMain, net, protocol, session } from 'electron'
import { createHash } from 'node:crypto'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { apiCredentials, checkServer, modeFor, serverOrigin, supportUrl } from './connection.js'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const scheme = 'acs'
const host = 'shop'
const appUrl = `${scheme}://${host}/`
const apiPort = Number(process.env.ACS_API_PORT || 8080)
const localOrigin = 'http://127.0.0.1:' + apiPort
const settingsFile = join(app.getPath('userData'), 'connection.json')
const configured = new Set()
let currentWindow
let currentOrigin
let switching = false
const assetMethods = ['GET', 'HEAD']
const apiMethods = [...assetMethods, 'POST', 'PUT', 'DELETE']

// Стандартная схема сохраняет адреса /products и /api, которые использует веб-версия.
protocol.registerSchemesAsPrivileged([
  { scheme, privileges: { standard: true, secure: true, supportFetchAPI: true } },
])

async function fetchApi(url, request, apiOrigin, profile) {
  try {
    const headers = new Headers()
    for (const name of ['accept', 'content-type', 'x-acs-csrf']) {
      if (request.headers.has(name)) headers.set(name, request.headers.get(name))
    }
    // Chromium хранит сессию HTTP API в профиле Electron.
    const response = await profile.fetch(apiOrigin + url.pathname + url.search, {
      method: request.method,
      headers,
      body: request.body ? await request.arrayBuffer() : undefined,
      credentials: apiCredentials(request, url.pathname),
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(10_000)]),
    })
    const responseHeaders = new Headers(response.headers)
    responseHeaders.delete('set-cookie')
    const hasBody = request.method !== 'HEAD' && response.status !== 204
    return new Response(hasBody ? response.body : null, { status: response.status, headers: responseHeaders })
  } catch {
    return new Response(null, { status: 502 })
  }
}

async function serveAsset(url, request, apiOrigin) {
  try {
    const assetPath = decodeURIComponent(url.pathname).slice(1) || 'index.html'
    const segments = assetPath.split('/')
    if (segments.some((segment) => !segment || /[\\:]|[. ]$/.test(segment))) {
      return new Response(null, { status: 404 })
    }

    const fileUrl = pathToFileURL(join(app.getAppPath(), 'dist', ...segments))
    const response = await net.fetch(fileUrl.href, { method: request.method })
    const headers = new Headers(response.headers)
    headers.set('Content-Security-Policy',
      "default-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none';"
      + " img-src 'self' blob:; connect-src 'self' " + new URL(supportUrl(apiOrigin)).origin)
    return new Response(response.body, { status: response.status, headers })
  } catch {
    return new Response(null, { status: 404 })
  }
}

function handleAppRequest(request, apiOrigin, profile) {
  const url = new URL(request.url)
  if (url.host !== host || url.username || url.password) {
    return new Response(null, { status: 404 })
  }
  const isApi = url.pathname.startsWith('/api/')
  const allowedMethods = isApi ? apiMethods : assetMethods
  if (!allowedMethods.includes(request.method)) {
    return new Response(null, { status: 405, headers: { Allow: allowedMethods.join(', ') } })
  }

  return isApi ? fetchApi(url, request, apiOrigin, profile) : serveAsset(url, request, apiOrigin)
}

function readOrigin() {
  try {
    const { origin } = JSON.parse(readFileSync(settingsFile, 'utf8'))
    const mode = modeFor(origin)
    return mode ? serverOrigin(mode, origin, localOrigin) : localOrigin
  } catch {
    return localOrigin
  }
}

// Профиль включает cookies, IndexedDB и localStorage. Старое окно до закрытия
// обращается только к своему серверу. Локальные данные остаются в исходном профиле.
function profileFor(origin) {
  const profile = origin === localOrigin ? session.defaultSession
    : session.fromPartition('persist:acs-' + createHash('sha256').update(origin).digest('hex'))
  if (!configured.has(profile)) {
    profile.protocol.handle(scheme, (request) => handleAppRequest(request, origin, profile))
    configured.add(profile)
  }
  return profile
}

async function openWindow(origin, remember = false) {
  const previous = currentWindow
  const window = new BrowserWindow({
    title: 'ACS',
    width: 1280,
    height: 850,
    ...previous?.getNormalBounds(),
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#f7f8fa',
    icon: join(app.getAppPath(), 'electron', 'icon.ico'),
    webPreferences: {
      session: profileFor(origin),
      preload: join(app.getAppPath(), 'electron', 'preload.cjs'),
      additionalArguments: ['--acs-origin=' + origin, '--acs-local=' + localOrigin],
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })

  window.on('page-title-updated', (event) => event.preventDefault())
  window.webContents.on('will-navigate', (event) => event.preventDefault())
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))

  try {
    await window.loadURL(appUrl)
    if (remember) {
      writeFileSync(settingsFile + '.tmp', JSON.stringify({ origin }), 'utf8')
      renameSync(settingsFile + '.tmp', settingsFile)
    }
  } catch (error) {
    window.destroy()
    throw error
  }
  currentWindow = window
  currentOrigin = origin
  if (previous?.isMaximized()) window.maximize()
  window.show()
  previous?.destroy()
}

async function connect(event, mode, address, reset) {
  if (event.sender !== currentWindow?.webContents || event.senderFrame !== event.sender.mainFrame
      || !event.senderFrame.url.startsWith(appUrl) || switching) {
    return { error: 'Окно подключения уже изменилось.' }
  }
  switching = true
  try {
    let origin
    try {
      origin = serverOrigin(mode, address, localOrigin)
      if (!(reset && mode === 'local')) await checkServer(origin, (url, options) => net.fetch(url, options))
    } catch (error) {
      return { error: error.message }
    }
    if (origin !== currentOrigin) await openWindow(origin, true)
    return { connected: true }
  } catch {
    return { error: 'Не удалось сохранить подключение. Проверьте доступ к папке ACS.' }
  } finally {
    switching = false
  }
}

app.whenReady()
  .then(() => {
    ipcMain.handle('acs:connect', connect)
    return openWindow(readOrigin())
  })
  .catch((error) => {
    dialog.showErrorBox('ACS', `Не удалось открыть приложение.\n${error.message}`)
    app.quit()
  })

app.on('window-all-closed', () => app.quit())
