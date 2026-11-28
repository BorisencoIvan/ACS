import { useEffect, useState } from 'react'
import Icon from '../components/Icon.jsx'
import { apiRequest } from '../utils/api.js'

function formatUptime(seconds) {
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor(seconds / 60) % 60
  return hours ? hours + ' ч ' + minutes + ' мин' : minutes + ' мин ' + seconds % 60 + ' с'
}

export default function ServerStatusPage() {
  const [attempt, setAttempt] = useState(0)
  const [status, setStatus] = useState({ loading: true })

  useEffect(() => {
    const controller = new AbortController()
    apiRequest('/api/admin/status', { signal: controller.signal }).then(
      (data) => { if (!controller.signal.aborted) setStatus({ data }) },
      (error) => { if (!controller.signal.aborted) setStatus({ error: error.message }) },
    )
    return () => controller.abort()
  }, [attempt])

  function reload() {
    setStatus({ loading: true })
    setAttempt((current) => current + 1)
  }

  return (
    <section className="container workspace" aria-labelledby="server-title">
      <div className="workspace-heading">
        <div>
          <a className="workspace-link" href="#admin-catalog">Управление каталогом</a>
          <h1 id="server-title">Состояние сервера</h1>
        </div>
        <button className="button button-secondary" type="button" onClick={reload} disabled={status.loading}>
          <Icon name="refresh" size={16} />Обновить
        </button>
      </div>
      {status.loading && <p role="status">Проверяем состояние…</p>}
      {status.error && <p className="workspace-error" role="alert">{status.error}</p>}
      {status.data && (
        <div className="status-cards" aria-live="polite">
          <div className="workspace-card status-card">
            <h2><Icon name="server" size={20} />API Spring Boot</h2>
            <p className="service-state service-up"><span />Доступен</p>
            <p className="workspace-description">Время работы · {formatUptime(status.data.uptimeSeconds)}</p>
          </div>
          <div className="workspace-card status-card">
            <h2><Icon name="box" size={20} />PostgreSQL</h2>
            <p className={'service-state ' + (status.data.databaseAvailable ? 'service-up' : 'service-down')}>
              <span />{status.data.databaseAvailable ? 'Доступна' : 'Недоступна'}
            </p>
          </div>
        </div>
      )}
    </section>
  )
}
