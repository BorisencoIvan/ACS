import { useState } from 'react'
import Icon from '../components/Icon.jsx'
import AdminManualForm from './AdminManualForm.jsx'
import AdminProductForm from './AdminProductForm.jsx'
import { formatPrice } from '../utils/catalog.js'

const productsPath = '/api/admin/products'

export default function AdminCatalogPage({ catalog, write, onChanged }) {
  const [editor, setEditor] = useState(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  function openEditor(product) {
    setError('')
    setMessage('')
    setEditor({ product })
  }

  async function saveProduct(values) {
    const id = editor.product?.id
    setError('')
    setBusy(true)
    try {
      await write(id ? productsPath + '/' + encodeURIComponent(id) : productsPath, id ? 'PUT' : 'POST', values)
      setEditor(null)
      setMessage(id ? 'Товар обновлён.' : 'Товар добавлен.')
      onChanged()
    } catch (failure) {
      setError(failure.message)
      if (failure.status === 409) onChanged()
    } finally {
      setBusy(false)
    }
  }

  async function deleteProduct(product) {
    if (!window.confirm('Удалить товар «' + product.name + '» из каталога?')) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await write(productsPath + '/' + encodeURIComponent(product.id), 'DELETE')
      setMessage('Товар удалён.')
      onChanged()
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  if (editor) {
    return (
      <AdminProductForm product={editor.product} categories={catalog.categories} groups={catalog.groups}
        busy={busy} error={error} onSave={saveProduct} onCancel={() => setEditor(null)}>
        {editor.product && <AdminManualForm key={editor.product.id} product={editor.product} write={write} />}
      </AdminProductForm>
    )
  }

  return (
    <section className="container workspace" aria-labelledby="admin-title">
      <div className="workspace-heading">
        <div>
          <a href="#admin-status" className="workspace-link">Состояние сервера</a>
          <h1 id="admin-title">Управление каталогом</h1>
        </div>
        <button type="button" className="button button-dark" disabled={busy || !catalog.categories.length}
          onClick={() => openEditor(null)}>
          <Icon name="add" size={18} />Добавить товар
        </button>
      </div>
      {message && <p className="workspace-success" role="status">{message}</p>}
      {error && <p className="workspace-error" role="alert">{error}</p>}
      {catalog.products.length > 0 ? (
        <div className="workspace-card admin-table-wrap" tabIndex={0} role="region" aria-label="Список товаров">
          <table className="admin-table">
            <thead>
              <tr><th>Товар</th><th>Категория</th><th>Цена, MDL</th><th>Остаток</th><th>Действия</th></tr>
            </thead>
            <tbody>
              {catalog.products.map((product) => (
                <tr key={product.id}>
                  <th scope="row">
                    <a className="admin-product-link" href={'#product/' + product.id}>{product.name}</a>
                    <small>{product.brand}</small>
                  </th>
                  <td>{product.categoryLabel}</td>
                  <td>{formatPrice(product.price)}</td>
                  <td>{product.stock}</td>
                  <td>
                    <div className="product-actions">
                      <button type="button" className="workspace-link" onClick={() => openEditor(product)} disabled={busy}
                        aria-label={'Изменить ' + product.name}>Изменить</button>
                      <button type="button" className="workspace-link workspace-link-danger" disabled={busy}
                        onClick={() => deleteProduct(product)} aria-label={'Удалить ' + product.name}>Удалить</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="workspace-card"><p className="workspace-description">В каталоге пока нет товаров.</p></div>
      )}
    </section>
  )
}
