import { useEffect, useState } from 'react'
import Header from './components/Header.jsx'
import Footer from './components/Footer.jsx'
import CatalogPage from './pages/CatalogPage.jsx'
import ProductPage from './pages/ProductPage.jsx'
import ComingSoonPage from './pages/ComingSoonPage.jsx'
import { AccountPage, LoginPage, SessionGate } from './pages/AccountPage.jsx'
import AdminCatalogPage from './pages/AdminCatalogPage.jsx'
import ServerStatusPage from './pages/ServerStatusPage.jsx'
import ConfiguratorPage from './pages/ConfiguratorPage.jsx'
import ComparePage from './pages/ComparePage.jsx'
import CartPage, { CheckoutPage } from './pages/CartPage.jsx'
import OrdersPage from './pages/OrdersPage.jsx'
import SupportPage from './pages/SupportPage.jsx'
import { signInLink } from './utils/commerce.js'
import { roleHome } from './utils/roles.js'
import { useSession } from './utils/useSession.js'
import { useShopState } from './utils/useShopState.js'
import './App.css'
import './Workspace.css'
import './Commerce.css'
import './Support.css'
import './Manuals.css'

const routesAfterLogin = new Set(['cart', 'checkout', 'configurator', 'compare', 'orders', 'support'])

// Адреса после # поддерживают кнопку «Назад» и не требуют настройки сервера.
function getPage() {
  return window.location.hash.slice(1) || 'catalog'
}

function goToPage(page) {
  window.location.hash = page
}

function CatalogStatus({ loading, onRetry }) {
  return (
    <div className="container coming-soon">
      <h1 role={loading ? 'status' : 'alert'}>
        {loading ? 'Загружаем каталог…' : 'Каталог временно недоступен'}
      </h1>
      {!loading && <button className="button button-dark" onClick={onRetry}>Повторить загрузку</button>}
    </div>
  )
}

function CheckoutRoute({ sessionGate, catalogFallback, customer, ...checkoutProps }) {
  const [accountChanged, setAccountChanged] = useState(false)

  if (accountChanged) {
    const signedIn = Boolean(sessionGate.session.user)
    return (
      <section className="container workspace workspace-narrow" aria-labelledby="checkout-interrupted-title">
        <div className="workspace-card">
          <h1 id="checkout-interrupted-title">Оформление заказа прервано</h1>
          <p className="workspace-error" role="alert">
            Аккаунт сменился. Войдите в учётку, в которой начали покупку, и откройте корзину заново.
          </p>
          <a className="button button-dark" href={signedIn ? '#account' : signInLink('cart')}>
            {signedIn ? 'Мой аккаунт' : 'Войти'}
          </a>
        </div>
      </section>
    )
  }

  return (
    <SessionGate {...sessionGate} role="CUSTOMER" loginHref={signInLink('checkout')}>
      {catalogFallback ?? <CheckoutPage key={customer?.id} customer={customer} {...checkoutProps}
        onAccountChanged={() => setAccountChanged(true)} />}
    </SessionGate>
  )
}

function App() {
  const { session, retrySession, write, authenticate, signOut } = useSession()
  const [route, setRoute] = useState(getPage)
  const [page, query] = route.split('?', 2)
  const params = new URLSearchParams(query)
  const [catalog, setCatalog] = useState({ status: 'loading' })
  const [loadAttempt, setLoadAttempt] = useState(0)
  const customer = session.user?.role === 'CUSTOMER' ? session.user : null
  const canShop = !session.user || Boolean(customer)
  const shop = useShopState(customer?.id)
  const cartCount = canShop ? Object.values(shop.cart.items).reduce((count, value) => count + value, 0) : null
  // Фильтры остаются при переходе в карточку товара и обратно.
  const [filters, setFilters] = useState({
    search: '', group: 'all', category: 'all', brand: 'all',
    minPrice: '', maxPrice: '', inStock: false, sort: 'recommended',
  })

  useEffect(() => {
    function handleNavigation() {
      setRoute(getPage())
      window.scrollTo({ top: 0, behavior: 'instant' })
    }
    window.addEventListener('hashchange', handleNavigation)
    return () => window.removeEventListener('hashchange', handleNavigation)
  }, [])

  useEffect(() => {
    const controller = new AbortController()

    async function loadCatalog() {
      try {
        const response = await fetch('/api/catalog', { signal: controller.signal, cache: 'no-store' })
        if (!response.ok) throw new Error(`HTTP ${response.status}`)

        const data = await response.json()
        if (!Array.isArray(data?.groups) || !Array.isArray(data?.categories) || !Array.isArray(data?.products)) {
          throw new Error('Неверный формат каталога')
        }
        if (!controller.signal.aborted) setCatalog({ status: 'ready', data })
      } catch {
        if (!controller.signal.aborted) setCatalog({ status: 'error' })
      }
    }

    loadCatalog()
    return () => controller.abort()
  }, [loadAttempt])

  function reloadCatalog() {
    setCatalog((current) => current.status === 'ready' ? current : { status: 'loading' })
    setLoadAttempt((attempt) => attempt + 1)
  }

  async function submitLogin(values) {
    const user = await authenticate(page, values)
    if (user.role === 'CUSTOMER') shop.claimGuestCart(user.id)
    const returnPage = params.get('return')
    goToPage(user.role === 'CUSTOMER' && routesAfterLogin.has(returnPage) ? returnPage : roleHome[user.role])
  }

  async function logOut() {
    await signOut()
    if (customer) shop.claimGuestCart(customer.id)
    goToPage('catalog')
  }

  function orderPlaced(order, cartKey) {
    shop.clearSubmittedCart(cartKey)
    reloadCatalog()
    goToPage('orders?placed=' + order.id)
  }

  const products = catalog.data?.products ?? []
  const addProduct = canShop ? (item) => shop.addProducts([item]) : undefined
  const isProductPage = page.startsWith('product/')
  const product = isProductPage ? products.find((item) => page === `product/${item.id}`) : null

  useEffect(() => {
    document.title = product ? `${product.name} — NEXUS` : 'NEXUS — магазин компьютеров и комплектующих'
  }, [product])

  let content
  const sessionGate = { session, onRetry: retrySession }
  const returnPage = routesAfterLogin.has(params.get('return')) ? params.get('return') : null
  const catalogStatus = <CatalogStatus loading={catalog.status === 'loading'} onRetry={reloadCatalog} />
  const withCatalog = (screen) => catalog.status === 'ready' ? screen : catalogStatus
  if (page === 'login' || page === 'register') {
    content = (
      <SessionGate {...sessionGate} allowGuest>
        {session.user ? <AccountPage user={session.user} />
          : <LoginPage key={page} register={page === 'register'} returnPage={returnPage} onSubmit={submitLogin} />}
      </SessionGate>
    )
  } else if (page === 'account') {
    content = <SessionGate {...sessionGate}><AccountPage user={session.user} /></SessionGate>
  } else if (page === 'master' || page === 'support') {
    const role = page === 'master' || session.user?.role === 'MASTER' ? 'MASTER' : 'CUSTOMER'
    content = (
      <SessionGate {...sessionGate} role={role} loginHref={signInLink('support')}>
        <SupportPage key={session.user?.id} user={session.user} write={write} requestId={params.get('request')}
          creating={params.get('new') === '1'} />
      </SessionGate>
    )
  } else if (page === 'admin-status') {
    content = <SessionGate {...sessionGate} role="ADMIN"><ServerStatusPage /></SessionGate>
  } else if (page === 'admin-catalog') {
    content = (
      <SessionGate {...sessionGate} role="ADMIN">
        {withCatalog(<AdminCatalogPage catalog={catalog.data} write={write} onChanged={reloadCatalog} />)}
      </SessionGate>
    )
  } else if (page === 'configurator') {
    content = withCatalog(<ConfiguratorPage products={products} selection={shop.draft} setSelection={shop.setDraft}
      customer={customer} canShop={canShop} addProducts={shop.addProducts} write={write} />)
  } else if (page === 'compare') {
    content = <SessionGate {...sessionGate} role="CUSTOMER" loginHref={signInLink('compare')}>
      {withCatalog(<ComparePage key={customer?.id} products={products} />)}
    </SessionGate>
  } else if (page === 'cart') {
    content = <SessionGate {...sessionGate} role="CUSTOMER" allowGuest>
      {withCatalog(<CartPage cart={shop.cart} products={products} setQuantity={shop.setQuantity} customer={customer} />)}
    </SessionGate>
  } else if (page === 'checkout') {
    content = <CheckoutRoute sessionGate={sessionGate} catalogFallback={catalog.status === 'ready' ? null : catalogStatus}
      cart={shop.cart} products={products} customer={customer} write={write}
      onCreated={orderPlaced} onCatalogChanged={reloadCatalog} />
  } else if (page === 'orders') {
    content = <SessionGate {...sessionGate} role="CUSTOMER" loginHref={signInLink('orders')}>
      <OrdersPage key={customer?.id} placed={params.get('placed')} />
    </SessionGate>
  } else if (page === 'admin-orders') {
    content = <SessionGate {...sessionGate} role="ADMIN">
      <OrdersPage key={session.user?.id} admin write={write} onCatalogChanged={reloadCatalog} />
    </SessionGate>
  } else if (page !== 'catalog' && !isProductPage) {
    content = <ComingSoonPage />
  } else if (catalog.status !== 'ready') {
    content = catalogStatus
  } else if (page === 'catalog') {
    content = <CatalogPage catalog={catalog.data} filters={filters} setFilters={setFilters} addProduct={addProduct} />
  } else if (product) {
    content = <ProductPage key={product.id} product={product} products={products} addProduct={addProduct} />
  } else {
    content = <ComingSoonPage />
  }

  return (
    <>
      <a className="skip-link" href="#main-content" onClick={(event) => {
        event.preventDefault()
        document.getElementById('main-content').focus()
      }}>Перейти к содержимому</a>
      <Header page={page} user={session.user} cartCount={cartCount} onSignOut={logOut} />
      <main id="main-content" tabIndex={-1}>{content}</main>
      <Footer />
    </>
  )
}

export default App
