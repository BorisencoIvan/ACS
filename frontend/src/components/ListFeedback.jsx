export default function ListFeedback({ loading, error, onRetry, children }) {
  if (loading) return <p className="workspace-description" role="status">Загружаем…</p>
  if (error) {
    return (
      <>
        <p className="workspace-error" role="alert">{error}</p>
        <button type="button" className="button button-secondary" onClick={onRetry}>Повторить загрузку</button>
      </>
    )
  }
  return children
}
