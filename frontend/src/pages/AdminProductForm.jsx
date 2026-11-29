import { useRef, useState } from 'react'
import Icon from '../components/Icon.jsx'
import { isProductPhoto } from '../utils/catalog.js'

const illustrations = {
  laptop: 'Ноутбук',
  desktop: 'Готовый компьютер',
  cpu: 'Процессор',
  gpu: 'Видеокарта',
  motherboard: 'Материнская плата',
  ram: 'Оперативная память',
  ssd: 'Накопитель',
  psu: 'Блок питания',
}

const tones = { mint: 'Зелёный', blue: 'Голубой', sand: 'Песочный', lavender: 'Сиреневый' }

export default function AdminProductForm({ product, categories, groups, busy, error, onSave, onCancel, children }) {
  const [category, setCategory] = useState(product?.category ?? '')
  const [image, setImage] = useState(product?.image || '/products/laptop.svg')
  const [tone, setTone] = useState(product?.tone || 'mint')
  const [specs, setSpecs] = useState(() => Object.entries(product?.specs ?? {})
    .map(([label, value], index) => ({ key: index, label, value })))
  const nextSpecKey = useRef(specs.length)

  function addSpec() {
    const key = nextSpecKey.current++
    setSpecs((current) => [...current, { key, label: '', value: '' }])
  }

  function updateSpec(key, field, value) {
    setSpecs((current) => current.map((spec) => spec.key === key ? { ...spec, [field]: value } : spec))
  }

  function removeSpec(key) {
    setSpecs((current) => current.filter((spec) => spec.key !== key))
  }

  function save(event) {
    event.preventDefault()
    const { socket, memoryType, psuWatts, recommendedPsuWatts, ...values } = Object.fromEntries(new FormData(event.currentTarget))
    onSave({
      ...values,
      price: Number(values.price),
      stock: Number(values.stock),
      expectedStock: product?.stock,
      compatibility: {
        socket,
        memoryType,
        psuWatts: psuWatts ? Number(psuWatts) : null,
        recommendedPsuWatts: recommendedPsuWatts ? Number(recommendedPsuWatts) : null,
      },
      specs: specs.map(({ label, value }) => ({ label, value })),
    })
  }

  const compatibility = category === product?.category ? product.compatibility : null
  const withSocket = category === 'cpu' || category === 'motherboard'
  const withMemory = category === 'motherboard' || category === 'ram'

  return (
    <section className="container workspace product-editor" aria-labelledby="product-editor-title">
      <div className="workspace-heading">
        <div>
          <button className="workspace-link" type="button" onClick={onCancel} disabled={busy}>
            <Icon name="back" size={17} /> К списку товаров
          </button>
          <h1 id="product-editor-title">{product ? 'Редактирование товара' : 'Новый товар'}</h1>
        </div>
      </div>
      <form className="workspace-card workspace-form" onSubmit={save}>
        <fieldset className="product-form-grid" disabled={busy}>
          <legend>Основные данные</legend>
          <label className="workspace-field field-wide">
            Название
            <input name="name" maxLength={160} defaultValue={product?.name} required />
          </label>
          <label className="workspace-field">
            Бренд
            <input name="brand" maxLength={80} defaultValue={product?.brand} required />
          </label>
          <label className="workspace-field">
            Категория
            <select name="category" value={category} onChange={(event) => setCategory(event.target.value)} required>
              <option value="" disabled>Выберите категорию</option>
              {groups.map((group) => (
                <optgroup key={group.id} label={group.label}>
                  {categories.filter((category) => category.group === group.id).map((category) => (
                    <option key={category.id} value={category.id}>{category.label}</option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          <label className="workspace-field">
            Цена, MDL
            <input name="price" type="number" min="0" max="9999999999.99" step="0.01"
              defaultValue={product?.price} required />
          </label>
          <label className="workspace-field">
            Остаток, шт.
            <input name="stock" type="number" min="0" max="2147483647" step="1"
              defaultValue={product?.stock ?? 0} required />
          </label>
          <label className="workspace-field field-wide">
            Краткие характеристики
            <input name="shortSpecs" maxLength={300} defaultValue={product?.shortSpecs} required />
          </label>
          <label className="workspace-field field-wide">
            Описание
            <textarea name="description" rows={4} maxLength={4000} defaultValue={product?.description} required />
          </label>
          <label className="workspace-field">
            Метка на карточке
            <input name="label" maxLength={60} defaultValue={product?.label} />
          </label>
          <label className="workspace-field">
            Поисковые слова
            <input name="keywords" maxLength={600} defaultValue={product?.keywords} />
          </label>
        </fieldset>
        {(withSocket || withMemory || category === 'psu' || category === 'gpu') && (
          <fieldset className="product-form-grid" key={category} disabled={busy}>
            <legend>Параметры для конфигуратора</legend>
            {withSocket && <label className="workspace-field">
              Сокет
              <input name="socket" defaultValue={compatibility?.socket} maxLength={24} placeholder="AM5" />
            </label>}
            {withMemory && <label className="workspace-field">
              Тип памяти
              <select name="memoryType" defaultValue={compatibility?.memoryType ?? ''}>
                <option value="">Выберите тип</option>
                {['DDR3', 'DDR4', 'DDR5'].map((type) => <option value={type} key={type}>{type}</option>)}
              </select>
            </label>}
            {category === 'psu' && <label className="workspace-field">
              Мощность, Вт
              <input name="psuWatts" type="number" min="1" max="2147483647" step="1" defaultValue={compatibility?.psuWatts} />
            </label>}
            {category === 'gpu' && <label className="workspace-field">
              Рекомендуемый блок питания, Вт
              <input name="recommendedPsuWatts" type="number" min="1" max="2147483647" step="1"
                defaultValue={compatibility?.recommendedPsuWatts} />
            </label>}
          </fieldset>
        )}
        <fieldset className="product-appearance" disabled={busy}>
          <legend>Оформление карточки</legend>
          <div className="product-form-grid">
            <label className="workspace-field">
              Изображение
              <select name="image" value={image} onChange={(event) => setImage(event.target.value)}>
                {isProductPhoto(product?.image) && <option value={product.image}>Фото товара</option>}
                {Object.entries(illustrations).map(([key, label]) => (
                  <option key={key} value={'/products/' + key + '.svg'}>{label}</option>
                ))}
              </select>
            </label>
            <label className="workspace-field">
              Фон карточки
              <select name="tone" value={tone} onChange={(event) => setTone(event.target.value)}>
                {Object.entries(tones).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </label>
          </div>
          <img className={'product-preview tone-' + tone} src={image} alt="Предпросмотр изображения" />
        </fieldset>
        <fieldset disabled={busy}>
          <legend>Подробные характеристики</legend>
          {specs.map(({ key, label, value }, index) => (
            <div className="spec-editor-row" key={key}>
              <label className="workspace-field">
                Название
                <input aria-label={'Характеристика ' + (index + 1)} maxLength={120} required value={label}
                  onChange={(event) => updateSpec(key, 'label', event.target.value)} />
              </label>
              <label className="workspace-field">
                Значение
                <input aria-label={'Значение характеристики ' + (index + 1)} maxLength={300} required value={value}
                  onChange={(event) => updateSpec(key, 'value', event.target.value)} />
              </label>
              <button type="button" className="workspace-link workspace-link-danger" onClick={() => removeSpec(key)}
                aria-label={'Убрать характеристику ' + (index + 1)}>Убрать</button>
            </div>
          ))}
          <button type="button" className="button button-secondary" onClick={addSpec} disabled={specs.length >= 40}>
            <Icon name="add" size={16} />Добавить характеристику
          </button>
        </fieldset>
        {error && <p className="workspace-error" role="alert">{error}</p>}
        <div className="workspace-actions">
          <button type="submit" className="button button-dark" disabled={busy}>
            {busy ? 'Сохраняем…' : 'Сохранить товар'}
          </button>
          <button type="button" className="button button-secondary" onClick={onCancel} disabled={busy}>Отмена</button>
        </div>
      </form>
      {children}
    </section>
  )
}
