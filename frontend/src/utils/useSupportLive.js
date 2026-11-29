import { useEffect, useEffectEvent, useState } from 'react'

export function useSupportLive(accountId, write, refresh) {
  const [status, setStatus] = useState('connecting')
  const getTicket = useEffectEvent(() => write('/api/support/live-ticket', 'POST'))
  const update = useEffectEvent(refresh)

  useEffect(() => {
    let active = true
    let socket
    let timer
    let delay = 1000

    function reconnect() {
      if (!active) return
      setStatus('reconnecting')
      timer = setTimeout(connect, delay)
      delay = Math.min(delay * 2, 16000)
    }

    async function connect() {
      try {
        const desktop = window.location.protocol === 'acs:'
        let origin = window.location.href
        if (desktop) {
          const response = await fetch('/desktop-config.json')
          const { apiPort } = await response.json()
          origin = 'http://127.0.0.1:' + apiPort
        }
        const { token } = await getTicket()
        if (!active) return
        const url = new URL('/api/support/live', origin)
        url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
        socket = new WebSocket(url, ['acs-support', 'ticket.' + token])
        socket.addEventListener('open', () => {
          if (!active) return
          delay = 1000
          setStatus('connected')
          update()
        })
        socket.addEventListener('message', (event) => {
          if (active && event.data === 'changed') update()
        })
        socket.addEventListener('close', reconnect)
      } catch {
        reconnect()
      }
    }

    connect()
    return () => {
      active = false
      clearTimeout(timer)
      socket?.close()
    }
  }, [accountId])

  return status
}
