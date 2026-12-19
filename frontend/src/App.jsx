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
import { useCatalog } from './utils/useCatalog.js'
import { useSession } from './utils/useSession.js'
import { useShopState } from './utils/useShopState.js'
import './App.css'
import './Workspace.css'
import './Commerce.css'
import './Support.css'
import './Manuals.css'

const routesAfterLogin = new Set(['cart', 'checkout', 'configurator', 'compare', 'orders', 'support'])
const serverRoutes = new Set(['login', 'register', 'account', 'support', 'master', 'admin-status', 'admin-catalog',
  'compare', 'checkout', 'orders', 'admin-orders'])
const catalogDate = new Intl.DateTimeFormat('ru-MD', { dateStyle: 'short', timeStyle: 'short' })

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
        {loading ? 'Загружаем каталог…' : 'Подключись к серверу, чтобы загрузить каталог'}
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
  const { catalog, reload: reloadCatalog } = useCatalog()
  const online = catalog.status === 'online'
  const offline = catalog.status === 'offline'
  const { session, retrySession, write, authenticate, signOut } = useSession(online)
  const [route, setRoute] = useState(getPage)
  const [page, query] = route.split('?', 2)
  const params = new URLSearchParams(query)
  const customer = session.user?.role === 'CUSTOMER' ? session.user : null
  const canShop = !session.user || Boolean(customer)
  const shop = useShopState(customer?.id ?? session.cachedCustomerId)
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
  const catalogStatus = <CatalogStatus loading={!offline} onRetry={reloadCatalog} />
  const withCatalog = (screen) => catalog.data ? screen : catalogStatus
  const checkingServerStatus = page === 'admin-status' && session.user?.role === 'ADMIN'
  if (!online && serverRoutes.has(page) && !checkingServerStatus) {
    content = offline ? (
      <section className="container coming-soon">
        <h1>Для этого раздела нужен сервер</h1>
        <p>Раздел откроется автоматически, когда связь восстановится.</p>
        <a className="button button-dark" href={page === 'checkout' ? '#cart' : '#catalog'}>
          {page === 'checkout' ? 'Вернуться в корзину' : 'Перейти в каталог'}
        </a>
      </section>
    ) : catalogStatus
  } else if (page === 'login' || page === 'register') {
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
    content = <SessionGate {...sessionGate} role="ADMIN">
      <ServerStatusPage online={online} databaseUnavailable={catalog.databaseUnavailable} onCheckConnection={reloadCatalog} />
    </SessionGate>
  } else if (page === 'admin-catalog') {
    content = (
      <SessionGate {...sessionGate} role="ADMIN">
        {withCatalog(<AdminCatalogPage catalog={catalog.data} write={write} onChanged={reloadCatalog} />)}
      </SessionGate>
    )
  } else if (page === 'configurator') {
    content = withCatalog(<ConfiguratorPage products={products} selection={shop.draft} setSelection={shop.setDraft}
      customer={customer} canShop={canShop} addProducts={shop.addProducts} write={write} online={online} />)
  } else if (page === 'compare') {
    content = <SessionGate {...sessionGate} role="CUSTOMER" loginHref={signInLink('compare')}>
      {withCatalog(<ComparePage key={customer?.id} products={products} />)}
    </SessionGate>
  } else if (page === 'cart') {
    const cart = withCatalog(<CartPage cart={shop.cart} products={products} previousProducts={catalog.beforeReconnect?.products}
      setQuantity={shop.setQuantity} customer={customer} online={online} />)
    content = online || !canShop ? <SessionGate {...sessionGate} role="CUSTOMER" allowGuest>{cart}</SessionGate> : cart
  } else if (page === 'checkout') {
    content = <CheckoutRoute sessionGate={sessionGate} catalogFallback={catalog.data ? null : catalogStatus}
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
  } else if (!catalog.data) {
    content = catalogStatus
  } else if (page === 'catalog') {
    content = <CatalogPage catalog={catalog.data} filters={filters} setFilters={setFilters} addProduct={addProduct} online={online} />
  } else if (product) {
    content = <ProductPage key={product.id} product={product} products={products} addProduct={addProduct} online={online} />
  } else {
    content = <ComingSoonPage />
  }

  return (
    <>
      <a className="skip-link" href="#main-content" onClick={(event) => {
        event.preventDefault()
        document.getElementById('main-content').focus()
      }}>Перейти к содержимому</a>
      <Header page={page} user={online ? session.user : null} cartCount={cartCount} onSignOut={logOut}
        connectionStatus={catalog.databaseUnavailable ? 'database-unavailable' : catalog.status} onRetry={reloadCatalog} />
      {offline && <div className="offline-banner">
        <div className="container offline-banner-content">
          <p role="status"><strong>Офлайн</strong>{catalog.updatedAt
            ? <> · Копия каталога от <time dateTime={new Date(catalog.updatedAt).toISOString()}>{catalogDate.format(catalog.updatedAt)}</time></>
            : catalog.databaseUnavailable ? ' · База данных недоступна' : ' · Связь с сервером недоступна'}</p>
          <button type="button" className="workspace-link" onClick={reloadCatalog}>Проверить связь</button>
        </div>
      </div>}
      <main id="main-content" tabIndex={-1}>{content}</main>
      <Footer />
    </>
  )
}

export default App
