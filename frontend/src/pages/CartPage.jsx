import { useState } from 'react'
import Icon from '../components/Icon.jsx'
import ProductImage from '../components/ProductImage.jsx'
import { formatPrice } from '../utils/catalog.js'
import { signInLink, totalPrice } from '../utils/commerce.js'

function cartView(cart, products) {
  const catalog = new Map(products.map((product) => [product.id, product]))
  const rows = Object.entries(cart.items).map(([id, quantity]) => {
    const product = catalog.get(id)
    return { id, product, quantity, unitPrice: product?.price ?? 0 }
  })
  return {
    rows,
    total: totalPrice(rows),
    canCheckout: rows.length > 0 && rows.every(({ product, quantity }) => product && product.stock >= quantity),
  }
}

function EmptyCart() {
  return (
    <div className="workspace-card commerce-empty">
      <Icon name="cart" size={29} />
      <h2>Корзина пуста</h2>
      <a className="button button-dark" href="#catalog">Перейти в каталог</a>
    </div>
  )
}

function OrderTotal({ lines, total, children }) {
  return (
    <aside className="workspace-card commerce-summary" aria-label="Сумма заказа">
      <h2>Итого</h2>
      <p className="workspace-description">Товаров · {lines.reduce((count, line) => count + line.quantity, 0)}</p>
      <div className="commerce-total"><span>К оплате за товары</span><strong>{formatPrice(total)} MDL</strong></div>
      {children}
    </aside>
  )
}

export default function CartPage({ cart, products, previousProducts, setQuantity, customer, online }) {
  const view = cartView(cart, products)
  const previousPrices = new Map(previousProducts?.map(({ id, price }) => [id, price]))
  return (
    <section className="container workspace" aria-labelledby="cart-title">
      <div className="workspace-heading">
        <div><h1 id="cart-title">Корзина</h1></div>
        <a className="button button-secondary" href="#catalog">Продолжить выбор</a>
      </div>
      {view.rows.length ? (
        <div className="commerce-layout">
          <ul className="workspace-card cart-list">
            {view.rows.map(({ id, product, quantity, unitPrice }) => (
              <li className="cart-row" key={id}>
                {product ? (
                  <>
                    <ProductImage product={product} online={online} className={'cart-image tone-' + product.tone}
                      alt="" width="80" height="64" />
                    <div className="cart-item-info">
                      <a className="workspace-link" href={'#product/' + product.id}>{product.name}</a>
                      <small>{formatPrice(unitPrice)} MDL за шт.</small>
                      {online && previousPrices.has(id) && previousPrices.get(id) !== unitPrice && (
                        <small className="cart-stock-warning">До обновления · {formatPrice(previousPrices.get(id))} MDL за шт.</small>
                      )}
                      {quantity > product.stock && (
                        <small className="cart-stock-warning">{product.stock
                          ? 'Доступно ' + product.stock + ' шт.' : 'Товара нет в наличии'}</small>
                      )}
                    </div>
                    <div className="cart-quantity" aria-label={'Количество ' + product.name} role="group">
                      <button type="button" aria-label={'Уменьшить количество ' + product.name} disabled={quantity <= 1}
                        onClick={() => setQuantity(id, quantity - 1)}>−</button>
                      <span>{quantity}</span>
                      <button type="button" aria-label={'Увеличить количество ' + product.name} disabled={quantity >= product.stock}
                        onClick={() => setQuantity(id, quantity + 1)}>+</button>
                    </div>
                    <strong className="cart-line-total">{formatPrice(totalPrice([{ quantity, unitPrice }]))} MDL</strong>
                  </>
                ) : (
                  <>
                    <span className="cart-image cart-image-missing"><Icon name="box" size={22} /></span>
                    <div className="cart-item-info"><strong>Товар недоступен</strong><small>Удали эту позицию, чтобы оформить заказ.</small></div>
                  </>
                )}
                <button className="workspace-link workspace-link-danger cart-remove" type="button"
                  aria-label={product ? 'Удалить ' + product.name : 'Удалить недоступный товар'}
                  onClick={() => setQuantity(id, 0)}>Удалить</button>
              </li>
            ))}
          </ul>
          <OrderTotal lines={view.rows} total={view.total}>
            {!online ? <p className="workspace-description">Оформление доступно при подключении к серверу.</p> : view.canCheckout ? (
              <a className="button button-dark" href={customer ? '#checkout' : signInLink('checkout')}>
                {customer ? 'Оформить заказ' : 'Войти и оформить'}
              </a>
            ) : <p className="workspace-error">Проверь доступность и количество товаров.</p>}
          </OrderTotal>
        </div>
      ) : <EmptyCart />}
    </section>
  )
}

export function CheckoutPage({ cart, products, customer, write, onCreated, onCatalogChanged, onAccountChanged }) {
  const view = cartView(cart, products)
  const [method, setMethod] = useState('PICKUP')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event) {
    event.preventDefault()
    if (!view.canCheckout || !cart.key || busy) return
    setBusy(true)
    setError('')
    try {
      const order = await write('/api/orders', 'POST', {
        ...Object.fromEntries(new FormData(event.currentTarget)),
        checkoutKey: cart.key,
        items: view.rows.map(({ id, quantity, unitPrice }) => ({ productId: id, quantity, unitPrice })),
      })
      onCreated(order, cart.key)
    } catch (failure) {
      if (failure.code === 'ACCOUNT_CHANGED') {
        onAccountChanged()
        return
      }
      setError(failure.message)
      if (failure.code === 'CART_CHANGED') onCatalogChanged()
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="container workspace" aria-labelledby="checkout-title">
      <div className="workspace-heading">
        <div><a className="workspace-link" href="#cart">Вернуться в корзину</a><h1 id="checkout-title">Оформление заказа</h1></div>
      </div>
      {!view.rows.length ? <EmptyCart /> : (
        <div className="commerce-layout">
          <form id="checkout-form" className="workspace-card workspace-form" onSubmit={submit}>
            <h2>Получатель</h2>
            <label className="workspace-field">
              Имя
              <input name="contactName" defaultValue={customer.name} autoComplete="name" maxLength={80} required disabled={busy} />
            </label>
            <label className="workspace-field">
              Телефон
              <input name="phone" type="tel" autoComplete="tel" maxLength={30} required disabled={busy} placeholder="+373" />
            </label>
            <label className="workspace-field">
              Способ получения
              <select name="deliveryMethod" value={method} onChange={(event) => setMethod(event.target.value)} disabled={busy}>
                <option value="PICKUP">Самовывоз</option>
                <option value="DELIVERY">Доставка</option>
              </select>
            </label>
            {method === 'DELIVERY' && (
              <label className="workspace-field">
                Адрес доставки
                <input name="address" autoComplete="street-address" maxLength={240} required disabled={busy} />
              </label>
            )}
            {error && <p className="workspace-error" role="alert">{error}</p>}
          </form>
          <OrderTotal lines={view.rows} total={view.total}>
            {!view.canCheckout && <p className="workspace-error" role="alert">Проверь товары в корзине.</p>}
            <button className="button button-dark" form="checkout-form" type="submit" disabled={busy || !view.canCheckout}>
              {busy ? 'Оформляем…' : 'Подтвердить заказ'}
            </button>
          </OrderTotal>
        </div>
      )}
    </section>
  )
}
