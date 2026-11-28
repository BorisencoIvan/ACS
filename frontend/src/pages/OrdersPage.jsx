import { useState } from 'react'
import Icon from '../components/Icon.jsx'
import ListFeedback from '../components/ListFeedback.jsx'
import { formatPrice } from '../utils/catalog.js'
import { orderStatuses, totalPrice } from '../utils/commerce.js'
import { useApiList } from '../utils/useApiList.js'

const statusActions = {
  NEW: [
    { status: 'IN_PROGRESS', label: 'Взять в обработку' },
    { status: 'CANCELLED', label: 'Отменить заказ' },
  ],
  IN_PROGRESS: [
    { status: 'COMPLETED', label: 'Отметить выполненным' },
    { status: 'CANCELLED', label: 'Отменить заказ' },
  ],
}

const orderDate = new Intl.DateTimeFormat('ru-MD', { dateStyle: 'medium', timeStyle: 'short' })

function OrderCard({ order, onStatus, busy, open }) {
  const nextStatuses = statusActions[order.status] ?? []
  return (
    <details className="workspace-card order-card" open={open || undefined}>
      <summary>
        <span className="order-number"><strong>Заказ №{order.id}</strong><small>{orderDate.format(new Date(order.createdAt))}</small></span>
        <span className={'order-status order-status-' + order.status.toLowerCase()}>{orderStatuses[order.status]}</span>
        <strong className="order-total">{formatPrice(order.total)} MDL</strong>
        <Icon name="chevron" size={16} />
      </summary>
      <div className="order-content">
        <dl className="order-contact">
          <div><dt>Получатель</dt><dd>{order.contactName}</dd></div>
          <div><dt>Телефон</dt><dd>{order.phone}</dd></div>
          <div><dt>Получение</dt><dd>{order.deliveryMethod === 'PICKUP' ? 'Самовывоз' : 'Доставка · ' + order.address}</dd></div>
        </dl>
        <ul className="order-lines">
          {order.items.map((item, index) => (
            <li key={index}>
              <span>{item.name}<small>{formatPrice(item.unitPrice)} MDL × {item.quantity}</small></span>
              <strong>{formatPrice(totalPrice([item]))} MDL</strong>
            </li>
          ))}
        </ul>
        {onStatus && nextStatuses.length > 0 && (
          <div className="workspace-actions">
            {nextStatuses.map(({ status, label }) => (
              <button key={status} className={'button ' + (status === 'CANCELLED' ? 'button-secondary' : 'button-dark')}
                type="button" disabled={busy} onClick={() => onStatus(order, status)}>{label}</button>
            ))}
          </div>
        )}
      </div>
    </details>
  )
}

export default function OrdersPage({ admin = false, placed, write, onCatalogChanged }) {
  const orders = useApiList(admin ? '/api/admin/orders' : '/api/orders')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function changeStatus(order, status) {
    if (status === 'CANCELLED' && !window.confirm('Отменить заказ №' + order.id + '?')) return
    setError('')
    setBusy(true)
    try {
      const updated = await write('/api/admin/orders/' + order.id + '/status', 'PUT', { status })
      orders.update((current) => current.map((item) => item.id === updated.id ? updated : item))
      if (status === 'CANCELLED') onCatalogChanged()
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="container workspace" aria-labelledby="orders-title">
      <div className="workspace-heading">
        <div><h1 id="orders-title">{admin ? 'Заказы покупателей' : 'Мои заказы'}</h1></div>
        {admin ? <button className="button button-secondary" type="button" onClick={orders.retry} disabled={busy || orders.loading}>
          <Icon name="refresh" size={16} />Обновить
        </button> : <a className="button button-secondary" href="#catalog">Перейти в каталог</a>}
      </div>
      <ListFeedback loading={orders.loading} error={orders.error} onRetry={orders.retry}>
        {placed && orders.data.some(({ id }) => String(id) === placed) &&
          <p className="workspace-success" role="status">Заказ №{placed} оформлен.</p>}
        {error && <p className="workspace-error" role="alert">{error}</p>}
        {orders.data.length ? (
          <div className="order-list">
            {orders.data.map((order) => <OrderCard key={order.id} order={order} open={String(order.id) === placed}
              busy={busy} onStatus={admin ? changeStatus : undefined} />)}
          </div>
        ) : <div className="workspace-card"><p>Здесь появятся оформленные заказы.</p></div>}
      </ListFeedback>
    </section>
  )
}
