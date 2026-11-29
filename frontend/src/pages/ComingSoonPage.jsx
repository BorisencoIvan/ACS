import Icon from '../components/Icon.jsx'

export default function ComingSoonPage() {
  return (
    <div className="container coming-soon">
      <span className="coming-soon-icon"><Icon name="search" size={40} /></span>
      <h1>Страница не найдена</h1>
      <p>Проверь адрес или вернись в каталог, чтобы продолжить выбор.</p>
      <a className="button button-dark" href="#catalog">Перейти в каталог<Icon name="arrow" size={18} /></a>
    </div>
  )
}
