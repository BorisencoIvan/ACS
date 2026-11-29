import { useState } from 'react'
import Icon from '../components/Icon.jsx'
import ListFeedback from '../components/ListFeedback.jsx'
import ProductImage from '../components/ProductImage.jsx'
import { formatPrice } from '../utils/catalog.js'
import { buildSlots, describeBuild, signInLink } from '../utils/commerce.js'
import { useApiList } from '../utils/useApiList.js'

function SavedBuilds({ selection, canSave, onLoad, write }) {
  const builds = useApiList('/api/builds')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState(null)

  async function save(event) {
    event.preventDefault()
    setBusy(true)
    setNotice(null)
    try {
      const build = await write('/api/builds', 'POST', { name, selection })
      builds.update((current) => [build, ...current])
      setName('')
      setNotice({ text: 'Сборка сохранена.' })
    } catch (error) {
      setNotice({ text: error.message, error: true })
    } finally {
      setBusy(false)
    }
  }

  async function remove(build) {
    if (!window.confirm('Удалить сборку «' + build.name + '»?')) return
    setBusy(true)
    setNotice(null)
    try {
      await write('/api/builds/' + build.id, 'DELETE')
      builds.update((current) => current.filter(({ id }) => id !== build.id))
      setNotice({ text: 'Сборка удалена.' })
    } catch (error) {
      setNotice({ text: error.message, error: true })
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="workspace-card saved-builds" aria-labelledby="saved-builds-title">
      <div className="commerce-subheading">
        <h2 id="saved-builds-title">Мои сборки</h2>
        <a className="workspace-link" href="#compare">К сравнению</a>
      </div>
      <form className="commerce-inline-form" onSubmit={save}>
        <label className="workspace-field">
          Название сборки
          <input required maxLength={80} value={name} onChange={(event) => setName(event.target.value)} />
        </label>
        <button type="submit" className="button button-dark" disabled={!canSave || busy || builds.loading || Boolean(builds.error)}>
          Сохранить сборку
        </button>
      </form>
      {notice && <p className={notice.error ? 'workspace-error' : 'workspace-success'} role={notice.error ? 'alert' : 'status'}>{notice.text}</p>}
      <ListFeedback loading={builds.loading} error={builds.error} onRetry={builds.retry}>
        {builds.data.length ? (
          <ul className="saved-build-list">
            {builds.data.map((build) => (
              <li key={build.id}>
                <div><strong>{build.name}</strong><small>Выбрано деталей · {Object.keys(build.parts).length}</small></div>
                <div className="workspace-actions">
                  <button type="button" className="workspace-link" onClick={() => onLoad(build)}>Открыть</button>
                  <button type="button" className="workspace-link workspace-link-danger" onClick={() => remove(build)} disabled={busy}
                    aria-label={'Удалить сборку ' + build.name}>Удалить</button>
                </div>
              </li>
            ))}
          </ul>
        ) : <p className="workspace-description">Здесь появятся сохранённые сборки.</p>}
      </ListFeedback>
    </section>
  )
}

export default function ConfiguratorPage({ products, selection, setSelection, customer, canShop, addProducts, write, online }) {
  const [basketNotice, setBasketNotice] = useState(null)
  const byId = new Map(products.map((product) => [product.id, product]))
  const build = describeBuild(selection, byId)
  const chosenCount = Object.keys(selection).length

  function selectPart(slot, id) {
    setBasketNotice(null)
    setSelection((current) => {
      const next = { ...current }
      if (id) next[slot] = id
      else delete next[slot]
      return next
    })
  }

  function openBuild(saved) {
    setBasketNotice(null)
    setSelection(Object.fromEntries(Object.entries(saved.parts)
      .map(([slot, part]) => [slot, part.productId ?? 'unavailable'])))
    window.scrollTo({ top: 0, behavior: 'instant' })
  }

  function addBuild() {
    const error = addProducts(build.components)
    setBasketNotice(error ? { error } : { text: 'Сборка добавлена в корзину.' })
  }

  return (
    <section className="container workspace" aria-labelledby="build-title">
      <div className="workspace-heading">
        <div><h1 id="build-title">Конфигуратор ПК</h1></div>
        {online && <a className="button button-secondary" href="#compare"><Icon name="compare" size={18} />Сравнение</a>}
      </div>
      <div className="commerce-layout">
        <div className="workspace-card build-parts">
          {buildSlots.map(({ id, label }) => {
            const part = build.picked[id]
            const options = products.filter((product) => product.category === id)
            return (
              <div className="build-part" key={id}>
                <div className={'build-part-icon' + (part ? ' tone-' + part.tone : '')}>
                  {part ? <ProductImage product={part} online={online} alt="" width="52" height="44" /> : <Icon name={id} size={24} />}
                </div>
                <label className="workspace-field">
                  {label}
                  <select name={id} value={selection[id] ?? ''} onChange={(event) => selectPart(id, event.target.value)}>
                    <option value="">Выбрать комплектующее</option>
                    {selection[id] && !part && <option value={selection[id]} disabled>Комплектующее недоступно</option>}
                    {options.map((product) => (
                      <option key={product.id} value={product.id}>
                        {product.name} · {formatPrice(product.price)} MDL{product.stock < 1 ? ' · нет в наличии' : ''}
                      </option>
                    ))}
                  </select>
                </label>
                {part && <a href={'#product/' + part.id} className="build-part-link" aria-label={'Открыть ' + part.name}><Icon name="arrow" size={18} /></a>}
              </div>
            )
          })}
        </div>
        <aside className="workspace-card commerce-summary" aria-labelledby="build-summary">
          <h2 id="build-summary">Твоя сборка</h2>
          <p className="workspace-description">Выбрано {chosenCount} из {buildSlots.length} комплектующих</p>
          <div className="commerce-total"><span>Стоимость</span><strong>{formatPrice(build.total)} MDL</strong></div>
          {build.issues.length > 0 && (
            <ul className="workspace-error build-issues" aria-live="polite">
              {build.issues.map((issue) => <li key={issue}>{issue}</li>)}
            </ul>
          )}
          {build.ready && <p className="build-check"><Icon name="check" size={17} />Проверки сокета, памяти и питания пройдены</p>}
          {canShop && <button className="button button-dark" type="button" disabled={!build.ready} onClick={addBuild}>
            <Icon name="cart" size={18} />Добавить сборку в корзину
          </button>}
          {basketNotice?.error && <p className="workspace-error" role="alert">{basketNotice.error}</p>}
          {basketNotice?.text && <p className="workspace-success" role="status">{basketNotice.text} <a className="workspace-link" href="#cart">Открыть корзину</a></p>}
          {online && canShop && !customer && <a className="workspace-link" href={signInLink('configurator')}>Войти, чтобы сохранить сборку</a>}
        </aside>
      </div>
      {online && customer && <SavedBuilds key={customer.id} selection={selection} onLoad={openBuild}
        canSave={chosenCount > 0 && build.components.length === chosenCount} write={write} />}
    </section>
  )
}
