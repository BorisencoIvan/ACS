import { useState } from 'react'
import ListFeedback from '../components/ListFeedback.jsx'
import { useApiList } from '../utils/useApiList.js'

const maxPdfSize = 40 * 1024 * 1024

export default function AdminManualForm({ product, write }) {
  const suffix = encodeURIComponent(product.id) + '/manual'
  const path = '/api/admin/products/' + suffix
  const manualInfo = useApiList('/api/products/' + suffix)
  const manual = manualInfo.data?.title ? manualInfo.data : null
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  async function save(event) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    setMessage('')
    if (data.get('file').size > maxPdfSize) {
      setError('Максимальный размер PDF — 40 МБ.')
      return
    }
    setError('')
    setBusy(true)
    try {
      const saved = await write(path, 'POST', data)
      manualInfo.update(() => saved)
      form.reset()
      setMessage('Руководство сохранено.')
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    if (!window.confirm('Удалить руководство с карточки товара?')) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await write(path, 'DELETE')
      manualInfo.update(() => null)
      setMessage('Руководство удалено.')
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="workspace-card admin-manual" aria-labelledby="admin-manual-title">
      <h2 id="admin-manual-title">Руководство к товару</h2>
      <ListFeedback {...manualInfo} onRetry={manualInfo.retry}>
        {manual && <p className="workspace-description">Текущий файл · {manual.fileName}</p>}
        <form className="workspace-form" onSubmit={save} key={JSON.stringify(manual)}>
          <div className="product-form-grid">
            <label className="workspace-field">Название для карточки
              <input name="title" maxLength={120} defaultValue={manual?.title} required disabled={busy} />
            </label>
            <label className="workspace-field">Язык
              <input name="language" maxLength={40} defaultValue={manual?.language} required disabled={busy} />
            </label>
          </div>
          <label className="workspace-field">Файл PDF
            <input name="file" type="file" accept=".pdf,application/pdf" required disabled={busy} />
            <small>До 40 МБ</small>
          </label>
          {message && <p className="workspace-success" role="status">{message}</p>}
          {error && <p className="workspace-error" role="alert">{error}</p>}
          <div className="workspace-actions">
            <button type="submit" className="button button-dark" disabled={busy}>
              {busy ? 'Подождите…' : manual ? 'Заменить PDF' : 'Прикрепить PDF'}
            </button>
            {manual && <button type="button" className="workspace-link workspace-link-danger" onClick={remove}
              disabled={busy}>Удалить руководство</button>}
          </div>
        </form>
      </ListFeedback>
    </section>
  )
}
