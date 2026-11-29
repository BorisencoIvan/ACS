import { useEffect, useState } from 'react'
import { apiRequest } from './api.js'

export function useApiList(path, revision = 0) {
  const [result, setResult] = useState({ data: [], loading: true })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    apiRequest(path, { signal: controller.signal }).then(
      (data) => { if (!controller.signal.aborted) setResult({ data, loading: false }) },
      (error) => {
        if (!controller.signal.aborted) {
          setResult((current) => ({ ...current, loading: false, error: error.message, errorStatus: error.status }))
        }
      },
    )
    return () => controller.abort()
  }, [path, attempt, revision])

  function retry() {
    setResult({ data: [], loading: true })
    setAttempt((current) => current + 1)
  }

  function update(transform) {
    setResult((current) => ({ ...current, data: transform(current.data) }))
  }

  return { ...result, retry, update }
}
