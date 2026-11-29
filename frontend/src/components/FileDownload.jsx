import { useState } from 'react'
import { apiResponse } from '../utils/api.js'

export default function FileDownload({ path, fileName, children, className = 'button button-secondary' }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function download() {
    setBusy(true)
    setError('')
    try {
      const response = await apiResponse(path)
      const url = URL.createObjectURL(await response.blob())
      const link = document.createElement('a')
      link.href = url
      link.download = fileName
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button type="button" className={className} disabled={busy} onClick={download}>
        {busy ? 'Скачиваем…' : children}
      </button>
      {error && <span className="file-error" role="alert">{error}</span>}
    </>
  )
}
