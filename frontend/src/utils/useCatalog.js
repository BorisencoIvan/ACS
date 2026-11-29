import { useCallback, useEffect, useState } from 'react'
import { apiRequest } from './api.js'
import { readCachedCatalog, saveCachedCatalog } from './offlineStorage.js'

const checkInterval = 4000

function validCatalog(data) {
  return Array.isArray(data?.groups) && Array.isArray(data?.categories) && Array.isArray(data?.products)
    && data.products.every((product) => typeof product?.id === 'string' && typeof product.name === 'string'
      && Number.isFinite(product.price) && Number.isInteger(product.stock) && product.specs
      && typeof product.specs === 'object' && typeof product.image === 'string')
}

export function useCatalog() {
  const [catalog, setCatalog] = useState({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const reload = useCallback(() => setAttempt((value) => value + 1), [])

  useEffect(() => {
    const controller = new AbortController()
    let connection = 'checking'
    let timer

    async function poll() {
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(6500)])
      const options = { signal, credentials: 'omit' }
      try {
        if (connection === 'online') {
          await apiRequest('/api/catalog/health', options)
        } else {
          const data = await apiRequest('/api/catalog', options)
          if (!validCatalog(data)) throw new Error('Неверный формат каталога')
          if (controller.signal.aborted) return
          const snapshot = { data, updatedAt: Date.now() }
          setCatalog((current) => ({
            ...snapshot,
            status: 'online',
            beforeReconnect: current.status === 'online' ? current.beforeReconnect : current.data,
          }))
          saveCachedCatalog(snapshot)
          connection = 'online'
        }
      } catch (error) {
        if (controller.signal.aborted) return
        connection = 'offline'
        const databaseUnavailable = error.code === 'DATABASE_UNAVAILABLE'
        setCatalog((current) => current.status === 'offline' && current.databaseUnavailable === databaseUnavailable
          ? current : { ...current, status: 'offline', databaseUnavailable })
      }
      if (!controller.signal.aborted) timer = setTimeout(poll, checkInterval)
    }

    async function start() {
      const cached = await readCachedCatalog()
      if (controller.signal.aborted) return
      if (validCatalog(cached?.data) && Number.isFinite(cached.updatedAt)) {
        setCatalog((current) => current.data ? current : { ...current, ...cached })
      }
      poll()
    }

    start()
    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [attempt])

  useEffect(() => {
    window.addEventListener('online', reload)
    window.addEventListener('offline', reload)
    return () => {
      window.removeEventListener('online', reload)
      window.removeEventListener('offline', reload)
    }
  }, [reload])

  return { catalog, reload }
}
