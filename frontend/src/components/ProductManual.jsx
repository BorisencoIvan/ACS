import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { formatFileSize } from '../utils/files.js'
import { useApiList } from '../utils/useApiList.js'
import FileDownload from './FileDownload.jsx'
import Icon from './Icon.jsx'

const PdfPreview = lazy(() => import('./PdfPreview.jsx'))

function ManualDownload({ path, manual }) {
  return (
    <FileDownload path={path + '?download=true'} fileName={manual.fileName}>
      <Icon name="download" size={17} />Скачать PDF
    </FileDownload>
  )
}

function ManualDialog({ path, manual, close }) {
  const dialog = useRef(null)
  useEffect(() => {
    const viewer = dialog.current
    viewer.showModal()
    return () => { viewer.close() }
  }, [])

  return (
    <dialog className="pdf-dialog" ref={dialog} aria-labelledby="pdf-dialog-title"
      onCancel={(event) => { event.preventDefault(); close() }}>
      <div className="pdf-header">
        <h2 id="pdf-dialog-title">{manual.title}</h2>
        <div className="pdf-header-actions">
          <ManualDownload path={path} manual={manual} />
          <button type="button" className="pdf-tool pdf-close" aria-label="Закрыть просмотр PDF" onClick={close}>
            <Icon name="close" size={21} />
          </button>
        </div>
      </div>
      <Suspense fallback={<p className="workspace-description pdf-feedback" role="status">Открываем PDF…</p>}>
        <PdfPreview path={path} />
      </Suspense>
    </dialog>
  )
}

export default function ProductManual({ productId }) {
  const path = '/api/products/' + encodeURIComponent(productId) + '/manual'
  const { data: manual, error, retry } = useApiList(path)
  const [preview, setPreview] = useState(false)

  if (error) {
    return (
      <div className="manual-unavailable">
        <p role="alert">Не удалось проверить наличие руководства.</p>
        <button type="button" className="workspace-link" onClick={retry}>Повторить</button>
      </div>
    )
  }
  if (!manual?.title) return null
  const filePath = path + '/file'

  return (
    <section className="product-manual" aria-labelledby="product-manual-title">
      <div className="product-manual-description">
        <span className="manual-icon"><Icon name="file" size={21} /></span>
        <div>
          <h2 id="product-manual-title">{manual.title}</h2>
          <p>PDF · {manual.language} · {formatFileSize(manual.size)}</p>
        </div>
      </div>
      <div className="workspace-actions">
        <button type="button" className="button button-secondary" onClick={() => setPreview(true)}>Посмотреть PDF</button>
        <ManualDownload path={filePath} manual={manual} />
      </div>
      {preview && <ManualDialog path={filePath} manual={manual} close={() => setPreview(false)} />}
    </section>
  )
}
