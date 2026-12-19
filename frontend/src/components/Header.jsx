import { useRef, useState } from 'react'
import Icon from './Icon.jsx'
import ConnectionSettings from './ConnectionSettings.jsx'
import { roleLabels } from '../utils/roles.js'

const links = [
  { page: 'catalog', label: 'Каталог' },
  { page: 'configurator', label: 'Конфигуратор' },
  { page: 'compare', label: 'Сравнение' },
  { page: 'support', label: 'Поддержка' },
]

function AccountMenu({ user, onSignOut }) {
  const menu = useRef(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function signOut() {
    setBusy(true)
    setError('')
    try {
      await onSignOut()
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  function closeMenu() {
    menu.current.open = false
  }

  if (!user) {
    return <a className="header-account account-trigger" href="#login" aria-label="Войти"><Icon name="user" size={18} />Войти</a>
  }

  return (
    <details className="header-account" ref={menu} onKeyDown={(event) => {
      if (event.key === 'Escape' && menu.current.open) {
        closeMenu()
        menu.current.querySelector('summary').focus()
      }
    }}>
      <summary className="account-trigger" aria-label="Аккаунт">
        <Icon name="user" size={18} /><span>Аккаунт</span><Icon name="chevron" size={13} />
      </summary>
      <div className="account-menu">
        <div className="account-menu-user"><strong>{user.name}</strong><span>{roleLabels[user.role]}</span></div>
        <a href="#account" onClick={closeMenu}>Мой аккаунт</a>
        {user.role === 'CUSTOMER' && <a href="#orders" onClick={closeMenu}>Мои заказы</a>}
        {user.role === 'CUSTOMER' && <a href="#support" onClick={closeMenu}>Мои обращения</a>}
        {user.role === 'ADMIN' && (
          <>
            <a href="#admin-catalog" onClick={closeMenu}>Управление каталогом</a>
            <a href="#admin-orders" onClick={closeMenu}>Заказы покупателей</a>
            <a href="#admin-status" onClick={closeMenu}>Состояние сервера</a>
          </>
        )}
        {user.role === 'MASTER' && <a href="#master" onClick={closeMenu}>Кабинет мастера</a>}
        <button type="button" onClick={signOut} disabled={busy}>{busy ? 'Выходим…' : 'Выйти'}</button>
        {error && <p className="workspace-error" role="alert">{error}</p>}
      </div>
    </details>
  )
}

export default function Header({ page, user, cartCount, onSignOut, connectionStatus, onRetry }) {
  const activePage = page.startsWith('product/') ? 'catalog' : page === 'master' ? 'support' : page
  return (
    <header className="site-header">
      <div className="topline"><div className="container topline-inner">
        <span>Техника для твоих идей</span><span>Цены в молдавских леях · MDL</span>
      </div></div>
      <div className="container header-inner">
        <a className="brand" href="#catalog" aria-label="NEXUS — каталог">
          <span className="brand-mark"><span /><span /><span /></span>NEXUS<span className="brand-dot">.</span>
        </a>
        <nav className="main-nav" aria-label="Основная навигация">
          {links.map((link) => {
            const target = link.page === 'support' && user?.role === 'MASTER' ? 'master' : link.page
            return (
              <a key={link.page} href={'#' + target} className={activePage === link.page ? 'nav-link active' : 'nav-link'}
                aria-current={activePage === link.page ? 'page' : undefined}>{link.label}</a>
            )
          })}
        </nav>
        <div className="header-actions">
          {cartCount !== null && (
            <a className="header-cart" href="#cart" aria-label={'Корзина, товаров ' + cartCount}
              aria-current={page === 'cart' ? 'page' : undefined}>
              <Icon name="cart" size={19} /><span className="header-cart-label">Корзина</span><span className="header-cart-count">{cartCount}</span>
            </a>
          )}
          <ConnectionSettings status={connectionStatus} onRetry={onRetry} />
          <AccountMenu key={page} user={user} onSignOut={onSignOut} />
        </div>
      </div>
    </header>
  )
}
