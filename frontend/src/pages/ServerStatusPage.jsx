import { useEffect, useState } from 'react'
import Icon from '../components/Icon.jsx'
import { apiRequest } from '../utils/api.js'

function formatUptime(seconds) {
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor(seconds / 60) % 60
  return hours ? hours + ' ч ' + minutes + ' мин' : minutes + ' мин ' + seconds % 60 + ' с'
}

export default function ServerStatusPage({ online, databaseUnavailable, onCheckConnection }) {
  const [attempt, setAttempt] = useState(0)
  const [status, setStatus] = useState({ loading: true })

  useEffect(() => {
    if (!online) return
    const controller = new AbortController()
    apiRequest('/api/admin/status', { signal: controller.signal }).then(
      (data) => { if (!controller.signal.aborted) setStatus({ data }) },
      (error) => { if (!controller.signal.aborted) setStatus({ error: error.message }) },
    )
    return () => controller.abort()
  }, [attempt, online])

  function reload() {
    if (!online) {
      onCheckConnection()
      return
    }
    setStatus({ loading: true })
    setAttempt((current) => current + 1)
  }

  // Ответ DATABASE_UNAVAILABLE подтверждает, что сам API доступен.
  const backendAvailable = online || databaseUnavailable
  const databaseAvailable = online && status.data?.databaseAvailable
  const database = !backendAvailable ? { state: 'service-unknown', label: 'Статус неизвестен' }
    : databaseAvailable ? { state: 'service-up', label: 'Доступна' } : { state: 'service-down', label: 'Недоступна' }

  return (
    <section className="container workspace" aria-labelledby="server-title">
      <div className="workspace-heading">
        <div>
          <a className="workspace-link" href="#admin-catalog">Управление каталогом</a>
          <h1 id="server-title">Состояние сервера</h1>
        </div>
        <button className="button button-secondary" type="button" onClick={reload} disabled={online && status.loading}>
          <Icon name="refresh" size={16} />Обновить
        </button>
      </div>
      {online && status.loading && <p role="status">Проверяем состояние…</p>}
      {online && status.error && <p className="workspace-error" role="alert">{status.error}</p>}
      {(!online || status.data) && (
        <div className="status-cards" aria-live="polite">
          <div className="workspace-card status-card">
            <h2><Icon name="server" size={20} />API Spring Boot</h2>
            <p className={'service-state ' + (backendAvailable ? 'service-up' : 'service-down')}>
              <span />{backendAvailable ? 'Доступен' : 'Недоступен'}
            </p>
            {online && status.data && <p className="workspace-description">Время работы · {formatUptime(status.data.uptimeSeconds)}</p>}
          </div>
          <div className="workspace-card status-card">
            <h2><Icon name="box" size={20} />PostgreSQL</h2>
            <p className={'service-state ' + database.state}>
              <span />{database.label}
            </p>
          </div>
        </div>
      )}
    </section>
  )
}
