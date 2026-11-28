import { useState } from 'react'
import ListFeedback from '../components/ListFeedback.jsx'
import { formatPrice } from '../utils/catalog.js'
import { buildSlots, totalPrice } from '../utils/commerce.js'
import { useApiList } from '../utils/useApiList.js'

function partView(part, catalog, slot) {
  if (!part) return null
  const product = catalog.get(part.productId)
  return { ...part, product: product?.category === slot ? product : null }
}

function PartCell({ part }) {
  if (!part) return <td>—</td>
  return (
    <td>
      {part.product ? (
        <>
          <a className="workspace-link" href={'#product/' + part.product.id}>{part.product.name}</a>
          <small>{formatPrice(part.product.price)} MDL</small>
        </>
      ) : <>{part.name}<small>Комплектующее недоступно</small></>}
    </td>
  )
}

function buildPrice(parts) {
  const selected = parts.filter(Boolean)
  if (selected.some((part) => !part.product)) return 'Недоступна'
  return formatPrice(totalPrice(selected.map(({ product }) => ({ unitPrice: product.price, quantity: 1 })))) + ' MDL'
}

export default function ComparePage({ products }) {
  const builds = useApiList('/api/builds')
  const [selected, setSelected] = useState({ first: '', second: '' })
  const catalog = new Map(products.map((product) => [product.id, product]))
  const first = builds.data.find(({ id }) => id === selected.first) || builds.data[0]
  const second = builds.data.find(({ id }) => id === selected.second && id !== first?.id)
    || builds.data.find(({ id }) => id !== first?.id)
  const rows = buildSlots.map(({ id, label }) => ({
    id,
    label,
    left: partView(first?.parts[id], catalog, id),
    right: partView(second?.parts[id], catalog, id),
  }))

  function selectBuild(event) {
    const { name, value } = event.target
    setSelected((current) => ({ ...current, [name]: value }))
  }

  return (
    <section className="container workspace" aria-labelledby="compare-title">
      <div className="workspace-heading">
        <div><h1 id="compare-title">Сравнение сборок</h1></div>
        <a className="button button-secondary" href="#configurator">Открыть конфигуратор</a>
      </div>
      <ListFeedback loading={builds.loading} error={builds.error} onRetry={builds.retry}>
        {first && second ? (
          <>
            <div className="compare-selects">
              <label className="workspace-field">
                Первая сборка
                <select name="first" value={first.id} onChange={selectBuild}>
                  {builds.data.map(({ id, name }) => <option key={id} value={id} disabled={id === second.id}>{name}</option>)}
                </select>
              </label>
              <label className="workspace-field">
                Вторая сборка
                <select name="second" value={second.id} onChange={selectBuild}>
                  {builds.data.map(({ id, name }) => <option key={id} value={id} disabled={id === first.id}>{name}</option>)}
                </select>
              </label>
            </div>
            <div className="workspace-card admin-table-wrap" role="region" aria-label="Сравнение деталей" tabIndex={0}>
              <table className="admin-table compare-table">
                <thead><tr><th scope="col">Комплектующее</th><th scope="col">{first.name}</th><th scope="col">{second.name}</th></tr></thead>
                <tbody>
                  {rows.map(({ id, label, left, right }) => {
                    const differs = left?.productId !== right?.productId || left?.name !== right?.name
                    return (
                      <tr key={id} className={differs ? 'compare-difference' : undefined}>
                        <th scope="row">{label}{differs && <span className="sr-only"> · Различается</span>}</th>
                        <PartCell part={left} /><PartCell part={right} />
                      </tr>
                    )
                  })}
                  <tr className="compare-total"><th scope="row">Стоимость деталей</th><td>{buildPrice(rows.map((row) => row.left))}</td><td>{buildPrice(rows.map((row) => row.right))}</td></tr>
                </tbody>
              </table>
            </div>
          </>
        ) : <div className="workspace-card"><p>Сохрани две сборки в конфигураторе, чтобы сравнить их.</p></div>}
      </ListFeedback>
    </section>
  )
}
