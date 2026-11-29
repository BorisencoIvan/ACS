import { useEffect, useRef, useState } from 'react'
import { apiRequest } from './api.js'

const sessionPath = '/api/auth/session'

export function useSession() {
  const [session, setSession] = useState({ status: 'loading' })
  const initialRequest = useRef(null)

  useEffect(() => {
    let active = true
    initialRequest.current ??= apiRequest(sessionPath)
    initialRequest.current.then(
      (data) => { if (active) setSession({ ...data, status: 'ready' }) },
      (error) => { if (active) setSession({ status: 'error', error: error.message }) },
    )
    return () => { active = false }
  }, [])

  function saveSession(data) {
    const next = { ...data, status: 'ready' }
    setSession(next)
    return next
  }

  async function refresh() {
    return saveSession(await apiRequest(sessionPath))
  }

  function retrySession() {
    setSession({ status: 'loading' })
    refresh().catch((error) => setSession({ status: 'error', error: error.message }))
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
    saveSession(await write('/api/auth/logout', 'POST'))
  }

  return { session, retrySession, write, authenticate, signOut }
}
