import assert from 'node:assert/strict'
import test from 'node:test'
import { apiCredentials, checkServer, modeFor, serverOrigin, supportUrl } from '../electron/connection.js'

const local = 'http://127.0.0.1:18080'
const lan = 'http://172.20.10.2:8080'

test('Локальный режим использует порт приложения и игнорирует ввод другого режима', () => {
  assert.equal(serverOrigin('local', lan, local), local)
  assert.equal(modeFor('http://localhost:5173'), 'local')
  assert.equal(modeFor(local), 'local')
  assert.equal(supportUrl(local), 'ws://127.0.0.1:18080/api/support/live')
})

test('Локальная сеть и раздача телефона сохраняют адрес и порт после перезапуска', () => {
  for (const [input, result] of [
    ['172.20.10.2', lan],
    ['172.20.10.2:8080', lan],
    [' http://172.20.10.2:8080/ ', lan],
    ['http://192.168.1.10:8081/', 'http://192.168.1.10:8081'],
    ['10.0.0.5:80', 'http://10.0.0.5:80'],
  ]) {
    const origin = serverOrigin('lan', input, local)
    assert.equal(origin, result)
    assert.equal(modeFor(origin), 'lan')
    assert.equal(serverOrigin(modeFor(origin), origin, local), origin)
  }
  assert.equal(supportUrl(lan), 'ws://172.20.10.2:8080/api/support/live')
})

test('Сохранённые внешние адреса не распознаются как допустимый режим', () => {
  for (const address of ['https://example.org', 'http://example.org', 'https://192.168.0.2', 'http://8.8.8.8']) {
    assert.equal(modeFor(address), null)
    assert.throws(() => serverOrigin('lan', address, local))
  }
  assert.throws(() => serverOrigin('unknown', lan, local))
})

test('Отклоняем чужие схемы, адреса с паролями, путями и неверные IP и порты', () => {
  for (const value of ['8.8.8.8', '127.0.0.1', '172.32.1.1', '10.0.0.256', '10.0.00.1',
    '192.168.0.3:65536', '192.168.0.3:0', '192.168.1.2/path', 'https://10.0.0.2',
    '', 'file:///app', 'http://me:p@10.0.0.2', '10.0.0.2?q=1', '10.0.0.2/#x', 'example.org']) {
    assert.throws(() => serverOrigin('lan', value, local))
  }
})

test('Electron проверяет связь и восстанавливает каталог без сессии даже после входа', () => {
  for (const credentials of ['same-origin', 'include', 'omit']) {
    const request = { method: 'GET', credentials }
    assert.equal(apiCredentials(request, '/api/catalog/health'), 'omit')
    assert.equal(apiCredentials(request, '/api/catalog'), 'omit')
  }
})

test('Запросы аккаунта и администратора сохраняют режим авторизации', () => {
  const request = { method: 'GET', credentials: 'same-origin' }
  assert.equal(apiCredentials(request, '/api/admin/status'), 'include')
  assert.equal(apiCredentials(request, '/api/auth/session'), 'include')
  assert.equal(apiCredentials({ method: 'POST' }, '/api/auth/login'), 'include')
  assert.equal(apiCredentials({ ...request, credentials: 'omit' }, '/api/admin/status'), 'omit')
})

test('Проверка адреса не передаёт сессию и не переходит по перенаправлениям', async () => {
  await checkServer(lan, async (url, options) => {
    assert.equal(url, lan + '/api/catalog/health')
    assert.equal(options.credentials, 'omit')
    assert.equal(options.redirect, 'error')
    assert.ok(options.signal)
    return new Response(null, { status: 204, headers: { 'X-ACS-Service': 'web' } })
  }, true)
  for (const code of [200, 302, 403, 502, 503]) {
    await assert.rejects(checkServer(lan, async () => new Response(null, { status: code })))
  }
  await assert.rejects(checkServer(lan, async () => { throw new TypeError('offline') }), /недоступен/)
})

test('Только ответ ACS о сбое БД указывает на недоступность базы при проверке адреса', async () => {
  const noDatabase = async () => Response.json({ code: 'DATABASE_UNAVAILABLE' }, { status: 503 })
  await assert.rejects(checkServer(lan, noDatabase), /Сервер доступен, но база данных недоступна/)
  const otherFailure = async () => new Response('Service unavailable', { status: 503 })
  await assert.rejects(checkServer(lan, otherFailure), /Сервис временно недоступен/)
})

test('Браузеру нужен собранный сайт, а приложению подходит и прежний сервер с каталогом', async () => {
  const api = async () => new Response(null, { status: 204, headers: { 'X-ACS-Service': 'api' } })
  await assert.rejects(checkServer(lan, api, true), /веб-версии/)
  await checkServer(lan, api)
  const old = async (url) => url.endsWith('/health') ? new Response(null, { status: 204 })
    : Response.json({ groups: [], products: [], categories: [] })
  await checkServer(local, old)
  await assert.rejects(checkServer(local, async () => new Response(null, { status: 204 })))
})
