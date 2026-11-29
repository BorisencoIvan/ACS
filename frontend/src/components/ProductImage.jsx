import { useEffect, useRef, useState } from 'react'
import { isProductPhoto } from '../utils/catalog.js'
import { readCachedPhoto, saveCachedPhoto } from '../utils/offlineStorage.js'

const illustrations = new Set(['laptop', 'desktop', 'cpu', 'gpu', 'motherboard', 'ram', 'ssd', 'psu'])
const pendingPhotos = new Map()

async function loadPhoto(path, online) {
  const cached = await readCachedPhoto(path)
  if (cached || !online) return cached
  if (pendingPhotos.has(path)) return pendingPhotos.get(path)

  const pending = fetch(path, { credentials: 'omit', signal: AbortSignal.timeout(5000) }).then(async (response) => {
    if (!response.ok || !response.headers.get('Content-Type')?.startsWith('image/')) return null
    const photo = await response.blob()
    if (photo.size === 0) return null
    await saveCachedPhoto(path, photo)
    return photo
  }).catch(() => null).finally(() => pendingPhotos.delete(path))
  pendingPhotos.set(path, pending)
  return pending
}

export default function ProductImage({ product, online, lazy = false, showNote = false, alt, ...attributes }) {
  const element = useRef(null)
  const fileUrl = useRef(null)
  const [visible, setVisible] = useState(!lazy)
  const [file, setFile] = useState(null)
  const path = product.image
  const hasPhoto = isProductPhoto(path)

  useEffect(() => {
    if (visible || !hasPhoto) return
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setVisible(true)
    }, { rootMargin: '150px' })
    observer.observe(element.current)
    return () => observer.disconnect()
  }, [visible, hasPhoto])

  useEffect(() => {
    if (!visible || !hasPhoto) return
    let active = true
    loadPhoto(path, online).then((photo) => {
      if (!active || !photo) return
      if (fileUrl.current) URL.revokeObjectURL(fileUrl.current)
      const url = URL.createObjectURL(photo)
      fileUrl.current = url
      setFile({ path, url })
    })
    return () => { active = false }
  }, [path, visible, hasPhoto, online])

  useEffect(() => () => {
    if (fileUrl.current) URL.revokeObjectURL(fileUrl.current)
  }, [])

  const photo = file?.path === path ? file.url : null
  const fallback = '/products/' + (illustrations.has(product.category) ? product.category : 'desktop') + '.svg'
  const example = product.id === 'nexus-play' || product.id === 'nexus-studio'
  const note = photo ? (example && 'Пример внешнего вида сборки') : 'Условная иллюстрация товара'

  return (
    <>
      <img {...attributes} ref={element} src={photo || (hasPhoto ? fallback : path)}
        alt={alt ?? (photo ? product.name : 'Условная иллюстрация: ' + product.name)} loading={lazy ? 'lazy' : undefined} />
      {showNote && note && <span className="illustration-note">{note}</span>}
    </>
  )
}
