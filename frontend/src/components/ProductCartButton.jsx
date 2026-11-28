import { useState } from 'react'
import Icon from './Icon.jsx'

export default function ProductCartButton({ product, addProduct, compact = false }) {
  const [notice, setNotice] = useState(null)
  const label = 'Добавить в корзину ' + product.name

  function add() {
    const error = addProduct(product)
    setNotice(error ? { error } : { added: true })
  }

  return (
    <div className={compact ? 'product-purchase product-purchase-compact' : 'product-purchase'}>
      <button type="button" className={compact ? 'product-more product-add' : 'button button-dark'}
        aria-label={label} title={compact ? 'В корзину' : undefined} onClick={add} disabled={product.stock < 1}>
        <Icon name={notice?.added ? 'check' : 'cart'} size={19} />{compact ? null : 'В корзину'}
      </button>
      {notice?.error && <p className="product-purchase-error" role="alert">{notice.error}</p>}
      {notice?.added && (compact
        ? <span className="sr-only" role="status">Товар добавлен в корзину.</span>
        : <a href="#cart" className="workspace-link" role="status">Товар добавлен. Открыть корзину</a>)}
    </div>
  )
}
