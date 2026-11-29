import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { apiResponse } from '../utils/api.js'
import Icon from './Icon.jsx'

GlobalWorkerOptions.workerSrc = workerUrl
const pdfAssets = new URL('/pdfjs/', window.location.href)

export default function PdfPreview({ path }) {
  const [pdf, setPdf] = useState(null)
  const [page, setPage] = useState(1)
  const [pageInput, setPageInput] = useState('1')
  const [renderedPage, setRenderedPage] = useState(null)
  const [zoom, setZoom] = useState(1)
  const [width, setWidth] = useState(0)
  const [error, setError] = useState('')
  const viewport = useRef(null)
  const canvas = useRef(null)

  useEffect(() => {
    const controller = new AbortController()
    let task
    async function load() {
      try {
        const response = await apiResponse(path, { signal: controller.signal })
        const data = await response.arrayBuffer()
        if (controller.signal.aborted) return
        task = getDocument({
          data,
          cMapUrl: new URL('cmaps/', pdfAssets).href,
          standardFontDataUrl: new URL('standard_fonts/', pdfAssets).href,
          iccUrl: new URL('iccs/', pdfAssets).href,
          wasmUrl: new URL('wasm/', pdfAssets).href,
          useWorkerFetch: true,
          useWasm: false,
        })
        const loaded = await task.promise
        if (!controller.signal.aborted) setPdf(loaded)
      } catch {
        if (!controller.signal.aborted) setError('Не удалось открыть PDF.')
      }
    }
    load()
    return () => {
      controller.abort()
      task?.destroy().catch(() => {})
    }
  }, [path])

  useLayoutEffect(() => {
    if (!pdf) return
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(viewport.current)
    return () => observer.disconnect()
  }, [pdf])

  useEffect(() => {
    if (!pdf || !width) return
    let active = true
    let render
    async function draw() {
      try {
        const source = await pdf.getPage(page)
        if (!active) return
        const fit = width / source.getViewport({ scale: 1 }).width
        const view = source.getViewport({ scale: fit * zoom })
        const ratio = Math.min(window.devicePixelRatio || 1, 2, 4608 / Math.max(view.width, view.height))
        const target = canvas.current
        target.width = Math.ceil(view.width * ratio)
        target.height = Math.ceil(view.height * ratio)
        target.style.width = view.width + 'px'
        target.style.height = view.height + 'px'
        render = source.render({ canvas: target, viewport: view, transform: [ratio, 0, 0, ratio, 0, 0] })
        await render.promise
        if (active) {
          setRenderedPage(page)
          setError('')
        }
      } catch {
        if (active) setError('Не удалось отобразить эту страницу.')
      }
    }
    draw()
    return () => {
      active = false
      render?.cancel()
    }
  }, [pdf, page, width, zoom])

  function goTo(number) {
    const next = Math.min(pdf.numPages, Math.max(1, Math.floor(number) || page))
    if (next !== page) viewport.current.scrollTo(0, 0)
    setPage(next)
    setPageInput(String(next))
  }

  if (!pdf) {
    return error ? <p className="workspace-error pdf-feedback" role="alert">{error}</p>
      : <p className="workspace-description pdf-feedback" role="status">Загружаем PDF…</p>
  }

  return (
    <>
      <div className="pdf-toolbar">
        <div className="pdf-pagination">
          <button type="button" className="pdf-tool" aria-label="Предыдущая страница" disabled={page <= 1}
            onClick={() => goTo(page - 1)}><Icon name="back" size={18} /></button>
          <form onSubmit={(event) => { event.preventDefault(); goTo(Number(pageInput)) }}>
            <input type="number" min="1" max={pdf.numPages} aria-label="Номер страницы"
              value={pageInput} onChange={(event) => setPageInput(event.target.value)}
              onBlur={() => goTo(Number(pageInput))} />
            <span>из {pdf.numPages}</span>
          </form>
          <button type="button" className="pdf-tool" aria-label="Следующая страница" disabled={page >= pdf.numPages}
            onClick={() => goTo(page + 1)}><Icon name="arrow" size={18} /></button>
        </div>
        <label className="pdf-scale">Масштаб
          <select value={zoom} onChange={(event) => setZoom(Number(event.target.value))}>
            <option value="1">По ширине</option>
            <option value="1.5">150%</option>
            <option value="2">200%</option>
            <option value="3">300%</option>
            <option value="4">400%</option>
          </select>
        </label>
      </div>
      {error && <p className="workspace-error pdf-feedback" role="alert">{error}</p>}
      <div className="pdf-viewport" ref={viewport} tabIndex={0} role="region" aria-label="Область просмотра PDF"
        aria-busy={renderedPage !== page && !error}>
        <canvas ref={canvas} role="img"
          aria-label={renderedPage === null ? 'Страница PDF' : 'Страница ' + renderedPage + ' из ' + pdf.numPages} />
      </div>
    </>
  )
}
