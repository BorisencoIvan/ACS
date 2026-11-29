import { useCallback, useEffect, useState } from 'react'
import { apiRequest } from './api.js'

const sessionPath = '/api/auth/session'
const localCustomerKey = 'acs.local-customer.v1'

function cachedCustomer() {
  try {
    return localStorage.getItem(localCustomerKey)
  } catch {
    return null
  }
}

export function useSession(online) {
  const [session, setSession] = useState(() => ({ status: 'loading', cachedCustomerId: cachedCustomer() }))

  const saveSession = useCallback((data, keepLocalCart = true) => {
    let cachedCustomerId = null
    if (data.user?.role === 'CUSTOMER') cachedCustomerId = data.user.id
    else if (!data.user && keepLocalCart) cachedCustomerId = cachedCustomer()
    try {
      if (cachedCustomerId) localStorage.setItem(localCustomerKey, cachedCustomerId)
      else localStorage.removeItem(localCustomerKey)
    } catch {
      // Локальная корзина остаётся доступна до закрытия окна.
    }
    const next = { ...data, cachedCustomerId, status: 'ready' }
    setSession(next)
    return next
  }, [])

  useEffect(() => {
    if (!online) return
    const controller = new AbortController()
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(6000)])
    apiRequest(sessionPath, { signal }).then(
      (data) => { if (!controller.signal.aborted) saveSession(data) },
      (error) => {
        if (!controller.signal.aborted) setSession((current) => ({ ...current, status: 'error', error: error.message }))
      },
    )
    return () => controller.abort()
  }, [online, saveSession])

  async function refresh() {
    return saveSession(await apiRequest(sessionPath, { signal: AbortSignal.timeout(6000) }))
  }

  function retrySession() {
    setSession((current) => ({ ...current, status: 'loading' }))
    refresh().catch((error) => setSession((current) => ({ ...current, status: 'error', error: error.message })))
  }

  async function write(path, method, body) {
    try {
      return await apiRequest(path, { method, body, csrfToken: session.csrfToken })
    } catch (error) {
      if (error.code === 'SESSION_CHANGED') {
        const current = await refresh()
        if (current.user?.id !== session.user?.id || current.user?.role !== session.user?.role) {
          throw Object.assign(new Error('Аккаунт сменился. Проверьте, под какой учёткой вы вошли.'), {
            code: 'ACCOUNT_CHANGED',
          })
        }
        return apiRequest(path, { method, body, csrfToken: current.csrfToken })
      }
      if (error.status === 401 && session.user) await refresh().catch(() => {})
      throw error
    }
  }

  async function authenticate(mode, values) {
    const data = await write('/api/auth/' + mode, 'POST', values)
    return saveSession(data).user
  }

  async function signOut() {
    saveSession(await write('/api/auth/logout', 'POST'), false)
  }

  return { session, retrySession, write, authenticate, signOut }
}
