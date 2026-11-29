export async function apiResponse(path, { method = 'GET', body, csrfToken, signal, credentials } = {}) {
  const headers = { Accept: 'application/json, application/problem+json' }
  const multipart = body instanceof FormData
  if (body !== undefined && !multipart) headers['Content-Type'] = 'application/json'
  if (csrfToken) headers['X-ACS-CSRF'] = csrfToken

  let response
  try {
    response = await fetch(path, {
      method,
      headers,
      body: multipart ? body : JSON.stringify(body),
      cache: 'no-store',
      signal,
      credentials,
    })
  } catch (error) {
    if (error.name === 'AbortError') throw error
    throw new Error('Не удалось связаться с сервером.')
  }

  if (!response.ok) {
    const problem = await response.json().catch(() => null)
    const message = response.status >= 500
      ? 'Сервер временно недоступен.'
      : 'Не удалось выполнить запрос.'
    throw Object.assign(new Error(problem?.detail || message), {
      status: response.status,
      code: problem?.code,
    })
  }
  return response
}

export async function apiRequest(path, options) {
  const response = await apiResponse(path, options)
  return response.status === 204 ? null : response.json()
}
