import { useRef, useState } from 'react'
import { checkServer, databaseUnavailableMessage, modeFor, serverOrigin } from '../../electron/connection.js'
import Icon from './Icon.jsx'
import '../Connection.css'

const desktop = window.acsDesktop
const current = desktop?.origin ?? window.location.origin
const activeMode = modeFor(current)
const local = desktop?.localOrigin ?? (activeMode === 'local' ? current : 'http://127.0.0.1:8080')
const connectionMessages = {
  online: 'Сервер доступен',
  offline: 'Сервер недоступен',
  'database-unavailable': databaseUnavailableMessage,
  loading: 'Проверяем соединение…',
}
const choices = [
  { id: 'local', name: 'Этот компьютер', icon: 'laptop', hint: 'Для работы с сервером на этом компьютере.' },
  { id: 'lan', name: 'Локальная сеть', icon: 'wifi', placeholder: '192.168.1.10:8080',
    hint: 'Введите IP компьютера с сервером в общей сети. Если порт не указан, используется 8080.' },
]

function savedLanAddress() {
  if (activeMode === 'lan') return current
  try {
    return localStorage.getItem('acs.address.lan') ?? ''
  } catch {
    return ''
  }
}

function SettingsDialog({ dialog, status, onRetry, onClose }) {
  const [mode, setMode] = useState(activeMode ?? 'local')
  const [lanAddress, setLanAddress] = useState(savedLanAddress)
  const [failure, setFailure] = useState(null)
  const [busy, setBusy] = useState(false)
  const choice = choices.find((item) => item.id === mode)
  const address = mode === 'local' ? local : lanAddress
  const unchanged = mode === activeMode && address === current
  // При смене статуса текущего сервера результат фоновой проверки уже актуальнее.
  const error = unchanged && failure?.status !== status ? '' : failure?.message
  const state = busy ? 'loading' : error ? 'offline' : unchanged ? status : 'pending'
  const feedback = error || connectionMessages[state] || 'Проверим адрес перед подключением'

  async function connect(reset = false) {
    if (busy) return
    setBusy(true)
    setFailure(null)
    try {
      const next = reset ? 'local' : mode
      const origin = serverOrigin(next, address, local)
      if (desktop) {
        const result = await (reset ? desktop.reset() : desktop.connect(next, origin))
        if (result.error) throw new Error(result.error)
      } else {
        // В браузере адрес страницы определяет и сервер, и хранилище сайта.
        // Переносить cookies и токены между доменами не требуется.
        await checkServer(origin, window.fetch.bind(window), origin !== current)
        if (origin !== current) {
          if (next === 'lan') {
            try { localStorage.setItem('acs.address.lan', origin) } catch { /* Адрес останется в истории браузера. */ }
          }
          window.location.assign(origin + '/')
          return
        }
      }
      dialog.current.close()
      onRetry()
    } catch (error) {
      setFailure({ status, message: error.message || 'Не удалось подключиться к серверу.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <dialog ref={dialog} className="connection-dialog" aria-labelledby="connection-title" onClose={onClose}
      onCancel={(event) => { if (busy) event.preventDefault() }}
      onClick={(event) => { if (event.target === event.currentTarget && !busy) dialog.current.close() }}>
      <form onSubmit={(event) => {
        event.preventDefault()
        connect()
      }}>
        <div className="connection-heading">
          <h2 id="connection-title">Настройки подключения</h2>
          <button className="icon-button" type="button" aria-label="Закрыть" disabled={busy}
            onClick={() => dialog.current.close()}><Icon name="close" /></button>
        </div>
        <fieldset disabled={busy}>
          <legend>Способ подключения</legend>
          <div className="connection-choices">
            {choices.map(({ id, name, icon }) => (
              <label key={id}>
                <input type="radio" className="sr-only" name="connection" value={id} checked={mode === id}
                  onChange={() => {
                    setMode(id)
                    setFailure(null)
                  }} />
                <Icon name={icon} size={23} />
                <span>{name}</span>
              </label>
            ))}
          </div>
          <label className="connection-label" htmlFor="connection-address">Адрес сервера</label>
          <input className="connection-address" type="text" inputMode="url" id="connection-address"
            aria-describedby="connection-hint" autoComplete="off" autoCapitalize="none" spellCheck={false}
            readOnly={mode === 'local'} placeholder={choice.placeholder} value={address}
            onChange={(event) => {
              setLanAddress(event.target.value)
              setFailure(null)
            }} />
          <p className="connection-hint" id="connection-hint">{choice.hint}</p>
        </fieldset>
        <p className="connection-feedback" role="status" data-state={state}>
          <span className="connection-dot" />{feedback}
        </p>
        <div className="connection-actions">
          <button type="button" className="button button-secondary" onClick={() => {
            setMode('local')
            setFailure(null)
            if (activeMode !== 'local') connect(true)
          }} disabled={busy}>По умолчанию</button>
          <button type="submit" className="button button-dark" disabled={busy}>
            {busy ? 'Подключаемся…' : 'Подключиться'}<Icon name="arrow" size={16} />
          </button>
        </div>
      </form>
    </dialog>
  )
}

export default function ConnectionSettings({ status, onRetry }) {
  const dialog = useRef(null)
  const [version, setVersion] = useState(0)
  return (
    <>
      <button type="button" aria-label="Настройки подключения" title={'Настройки подключения · ' + current}
        aria-haspopup="dialog" className="connection-trigger" data-state={status}
        onClick={() => dialog.current.showModal()}>
        <Icon name="settings" size={21} /><span className="connection-dot" />
      </button>
      <SettingsDialog key={version} dialog={dialog} status={status} onRetry={onRetry}
        onClose={() => setVersion((value) => value + 1)} />
    </>
  )
}
