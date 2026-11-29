import { app, BrowserWindow, dialog, net, protocol } from 'electron'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const scheme = 'acs'
const host = 'shop'
const appUrl = `${scheme}://${host}/`
const apiPort = Number(process.env.ACS_API_PORT || 8080)
const apiOrigin = 'http://127.0.0.1:' + apiPort
const contentSecurityPolicy = "default-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none';"
  + " img-src 'self' blob:; connect-src 'self' ws://127.0.0.1:" + apiPort
const assetMethods = ['GET', 'HEAD']
const apiMethods = [...assetMethods, 'POST', 'PUT', 'DELETE']

// Стандартная схема сохраняет адреса /products и /api, которые использует веб-версия.
protocol.registerSchemesAsPrivileged([
  { scheme, privileges: { standard: true, secure: true, supportFetchAPI: true } },
])

async function fetchApi(url, request) {
  try {
    const headers = new Headers()
    for (const name of ['accept', 'content-type', 'x-acs-csrf']) {
      if (request.headers.has(name)) headers.set(name, request.headers.get(name))
    }
    // Chromium хранит сессию HTTP API в профиле Electron.
    const response = await net.fetch(apiOrigin + url.pathname + url.search, {
      method: request.method,
      headers,
      body: request.body ? await request.arrayBuffer() : undefined,
      credentials: request.credentials === 'omit' ? 'omit' : 'include',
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

async function serveAsset(url, request) {
  try {
    const assetPath = decodeURIComponent(url.pathname).slice(1) || 'index.html'
    const segments = assetPath.split('/')
    if (segments.some((segment) => !segment || /[\\:]|[. ]$/.test(segment))) {
      return new Response(null, { status: 404 })
    }

    const fileUrl = pathToFileURL(join(app.getAppPath(), 'dist', ...segments))
    const response = await net.fetch(fileUrl.href, { method: request.method })
    const headers = new Headers(response.headers)
    headers.set('Content-Security-Policy', contentSecurityPolicy)
    return new Response(response.body, { status: response.status, headers })
  } catch {
    return new Response(null, { status: 404 })
  }
}

function handleAppRequest(request) {
  const url = new URL(request.url)
  if (url.host !== host || url.username || url.password) {
    return new Response(null, { status: 404 })
  }
  const isApi = url.pathname.startsWith('/api/')
  const allowedMethods = isApi ? apiMethods : assetMethods
  if (!allowedMethods.includes(request.method)) {
    return new Response(null, { status: 405, headers: { Allow: allowedMethods.join(', ') } })
  }

  if (url.pathname === '/desktop-config.json') return Response.json({ apiPort })
  return isApi ? fetchApi(url, request) : serveAsset(url, request)
}

async function openWindow() {
  const window = new BrowserWindow({
    title: 'ACS',
    width: 1280,
    height: 850,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#f7f8fa',
    icon: join(app.getAppPath(), 'electron', 'icon.ico'),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })

  window.on('page-title-updated', (event) => event.preventDefault())
  window.webContents.on('will-navigate', (event) => event.preventDefault())
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))

  await window.loadURL(appUrl)
  window.show()
}

app.whenReady()
  .then(() => {
    protocol.handle(scheme, handleAppRequest)
    return openWindow()
  })
  .catch((error) => {
    dialog.showErrorBox('ACS', `Не удалось открыть приложение.\n${error.message}`)
    app.quit()
  })

app.on('window-all-closed', () => app.quit())
