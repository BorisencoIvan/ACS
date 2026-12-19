// Общие правила для окна настроек и основного процесса Electron.
function privateHost(host) {
  const parts = host.split('.')
  if (parts.length !== 4 || !parts.every((part) => /^(0|[1-9]\d{0,2})$/.test(part) && Number(part) <= 255)) return false
  const [a, b] = parts.map(Number)
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254)
}

export function modeFor(origin) {
  const { hostname, protocol } = new URL(origin)
  if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]') return 'local'
  return protocol === 'http:' && privateHost(hostname) ? 'lan' : null
}

export function serverOrigin(mode, address, localOrigin) {
  if (mode === 'local') return localOrigin
  if (mode !== 'lan') throw new Error('Выберите способ подключения.')
  const value = typeof address === 'string' ? address.trim() : ''
  if (!value) throw new Error('Укажите адрес сервера.')
  const match = /^(?:http:\/\/)?([\d.]+)(?::(\d{1,5}))?\/?$/i.exec(value)
  if (!match || !privateHost(match[1])) {
    throw new Error('Нужен локальный IPv4-адрес, например 192.168.1.10:8080.')
  }
  const [, host, port = '8080'] = match
  if (Number(port) < 1 || Number(port) > 65535) throw new Error('Порт должен быть от 1 до 65535.')
  // Явный порт 80 должен сохраниться и после повторного чтения настроек.
  return 'http://' + host + ':' + Number(port)
}

export function supportUrl(origin) {
  const url = new URL('/api/support/live', origin)
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  return url.href
}

// При переходе через acs:// Electron может потерять credentials: 'omit'.
// Проверка связи и повторная загрузка каталога не должны ждать чтения сессии из БД.
export function apiCredentials({ method, credentials }, pathname) {
  if (method === 'GET' && (pathname === '/api/catalog/health' || pathname === '/api/catalog')) return 'omit'
  return credentials === 'omit' ? 'omit' : 'include'
}

export const databaseUnavailableMessage = 'Сервер доступен, но база данных недоступна.'

// Проверка без cookies до смены сервера. Перенаправления и обычные HTML-страницы не подходят.
export async function checkServer(origin, request, needWebsite = false) {
  const response = await request(origin + '/api/catalog/health', {
    credentials: 'omit', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(6500),
  }).catch(() => null)
  if (!response) throw new Error('Сервер недоступен. Проверьте адрес и подключение к сети.')
  if (response.status === 503) {
    const problem = await response.json().catch(() => null)
    if (problem?.code === 'DATABASE_UNAVAILABLE') throw new Error(databaseUnavailableMessage)
    throw new Error('Сервис временно недоступен. Попробуйте подключиться позже.')
  }
  if (response.status !== 204) throw new Error('Сервер ACS не ответил на проверку. Проверьте адрес.')
  const service = response.headers.get('X-ACS-Service')
  if (needWebsite && service !== 'web') throw new Error('На этом сервере нет веб-версии ACS.')
  if (service === 'web' || service === 'api') return
  // Совместимость с сервером этапа 8, который не присылал X-ACS-Service.
  const catalog = await request(origin + '/api/catalog', {
    credentials: 'omit', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(6500),
  }).then((result) => result.ok && result.json()).catch(() => null)
  if (!Array.isArray(catalog?.products) || !Array.isArray(catalog.groups) || !Array.isArray(catalog.categories)) {
    throw new Error('По этому адресу не найден каталог ACS.')
  }
}
