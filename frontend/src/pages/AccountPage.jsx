import { useState } from 'react'
import { roleLabels } from '../utils/roles.js'

export function LoginPage({ register, returnPage, onSubmit }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event) {
    event.preventDefault()
    const values = Object.fromEntries(new FormData(event.currentTarget))
    if (register) {
      const passwordLength = [...values.password].length
      if (passwordLength < 15 || passwordLength > 128) {
        setError('Введите пароль от 15 до 128 символов.')
        return
      }
    }
    setBusy(true)
    setError('')
    try {
      await onSubmit(values)
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="container workspace workspace-narrow" aria-labelledby="login-title">
      <div className="workspace-card auth-card">
        <h1 id="login-title">{register ? 'Создать аккаунт' : 'Войти в аккаунт'}</h1>
        <form className="workspace-form" onSubmit={submit}>
          {register && (
            <label className="workspace-field">
              Имя
              <input name="name" autoComplete="name" maxLength={80} required />
            </label>
          )}
          <label className="workspace-field">
            Электронная почта
            <input type="email" name="email" autoComplete="username" maxLength={254} required />
          </label>
          <label className="workspace-field">
            Пароль
            <input type="password" name="password" autoComplete={register ? 'new-password' : 'current-password'}
              minLength={register ? 15 : undefined} maxLength={256}
              aria-describedby={register ? 'password-length' : undefined} required />
            {register && <small id="password-length">От 15 до 128 символов.</small>}
          </label>
          {error && <p className="workspace-error" role="alert">{error}</p>}
          <button className="button button-dark" disabled={busy}>
            {busy ? 'Подождите…' : register ? 'Зарегистрироваться' : 'Войти'}
          </button>
        </form>
        <div className="auth-switch">
          <span>{register ? 'Уже есть аккаунт?' : 'Впервые в NEXUS?'}</span>
          <a className="workspace-link" href={(register ? '#login' : '#register') + (returnPage ? '?return=' + returnPage : '')}>
            {register ? 'Войти' : 'Создать аккаунт'}
          </a>
        </div>
      </div>
    </section>
  )
}

export function SessionGate({ session, onRetry, role, allowGuest = false, loginHref = '#login', children }) {
  if (session.status === 'loading') {
    return <div className="container workspace"><p role="status">Проверяем вход…</p></div>
  }
  if (session.status === 'error') {
    return (
      <div className="container workspace">
        <h1>Аккаунт временно недоступен</h1>
        <p className="workspace-error" role="alert">{session.error}</p>
        <button className="button button-dark" onClick={onRetry}>Повторить</button>
      </div>
    )
  }
  if (session.user ? role && session.user.role !== role : !allowGuest) {
    return (
      <div className="container workspace">
        <h1>{session.user ? 'Доступ ограничен' : 'Войдите в аккаунт'}</h1>
        <p className="workspace-description">
          {session.user ? 'Для этого раздела нужна соответствующая роль.' : 'Для открытия раздела нужен аккаунт.'}
        </p>
        <a className="button button-dark" href={session.user ? '#account' : loginHref}>
          {session.user ? 'Мой аккаунт' : 'Войти'}
        </a>
      </div>
    )
  }
  return children
}

export function AccountPage({ user }) {
  return (
    <section className="container workspace workspace-narrow" aria-labelledby="account-title">
      <div className="workspace-card">
        <h1 id="account-title">Мой аккаунт</h1>
        <dl className="account-facts">
          <div><dt>Имя</dt><dd>{user.name}</dd></div>
          <div><dt>Электронная почта</dt><dd>{user.email}</dd></div>
          <div><dt>Роль</dt><dd>{roleLabels[user.role]}</dd></div>
        </dl>
        <div className="workspace-actions">
          <a className="button button-dark" href="#catalog">Перейти в каталог</a>
          {user.role === 'CUSTOMER' && <a className="button button-secondary" href="#orders">Мои заказы</a>}
        </div>
      </div>
    </section>
  )
}

export function MasterPage() {
  return (
    <section className="container workspace workspace-narrow" aria-labelledby="master-title">
      <div className="workspace-card">
        <h1 id="master-title">Кабинет мастера</h1>
        <p className="workspace-description">Здесь будут обращения покупателей после подключения чата.</p>
        <a className="button button-dark" href="#catalog">Открыть каталог</a>
      </div>
    </section>
  )
}
