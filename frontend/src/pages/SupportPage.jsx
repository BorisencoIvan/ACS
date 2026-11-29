import { useLayoutEffect, useRef, useState } from 'react'
import FileDownload from '../components/FileDownload.jsx'
import Icon from '../components/Icon.jsx'
import ListFeedback from '../components/ListFeedback.jsx'
import { formatFileSize } from '../utils/files.js'
import { newKey } from '../utils/requestKey.js'
import { useApiList } from '../utils/useApiList.js'
import { useSupportLive } from '../utils/useSupportLive.js'

const requestsPath = '/api/support/requests'
const maxAttachmentSize = 10 * 1024 * 1024
const messageDate = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'short', timeStyle: 'short' })

function NewRequest({ write, onOpened }) {
  const key = useRef(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event) {
    event.preventDefault()
    const data = Object.fromEntries(new FormData(event.currentTarget))
    key.current ??= newKey()
    setBusy(true)
    setError('')
    try {
      const request = await write(requestsPath, 'POST', { ...data, key: key.current })
      onOpened(request)
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="workspace-card support-new" aria-labelledby="support-new-title">
      <h2 id="support-new-title">Новое обращение</h2>
      <form className="workspace-form" onSubmit={submit} onChange={() => { key.current = null }}>
        <label className="workspace-field">Тема
          <input name="subject" maxLength={120} required disabled={busy} />
        </label>
        <label className="workspace-field">Сообщение
          <textarea name="body" rows={5} maxLength={4000} required disabled={busy} />
        </label>
        {error && <p className="workspace-error" role="alert">{error}</p>}
        <div className="workspace-actions">
          <button type="submit" className="button button-dark" disabled={busy}>
            {busy ? 'Отправляем…' : 'Создать обращение'}
          </button>
          <a className="workspace-link" href="#support">Отмена</a>
        </div>
      </form>
    </section>
  )
}

function RequestList({ items, selectedId, master, href, empty }) {
  return items.length ? (
    <ul className="support-requests">
      {items.map((item) => (
        <li key={item.id}>
          <a className="support-request-link" href={href(item.id)} aria-current={item.id === selectedId ? 'page' : undefined}>
            <strong>{item.subject}</strong>
            <span>{master ? item.customerName : item.masterName || 'В ожидании мастера'}</span>
          </a>
        </li>
      ))}
    </ul>
  ) : <p className="support-empty-list">{empty}</p>
}

function ClaimRequest({ request, write, onOpened, refresh }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function claim() {
    setBusy(true)
    setError('')
    try {
      const assigned = await write(requestsPath + '/' + request.id + '/claim', 'POST')
      onOpened(assigned)
    } catch (failure) {
      setError(failure.message)
      if (failure.status === 409) refresh()
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="workspace-card support-claim" aria-labelledby="support-claim-title">
      <h2 id="support-claim-title">{request.subject}</h2>
      <p className="workspace-description">Покупатель · {request.customerName}</p>
      {error && <p className="workspace-error" role="alert">{error}</p>}
      <button type="button" className="button button-dark" onClick={claim} disabled={busy}>
        {busy ? 'Открываем…' : 'Взять в работу'}
      </button>
    </section>
  )
}

function Attachment({ path, file }) {
  return (
    <div className="support-attachment">
      {file.mediaType.startsWith('image/') && (
        <img src={path + '?preview=true'} alt={'Вложение «' + file.fileName + '»'} loading="lazy" />
      )}
      <FileDownload path={path} fileName={file.fileName} className="support-attachment-link">
        <Icon name="download" size={17} />
        <strong>{file.fileName}</strong>
        <span>{formatFileSize(file.size)}</span>
      </FileDownload>
    </div>
  )
}

function ConversationHistory({ messages, accountId, path }) {
  const history = useRef(null)
  const follow = useRef(true)
  const last = messages.at(-1)
  useLayoutEffect(() => {
    if (follow.current || last?.authorId === accountId) {
      const list = history.current
      list.scrollTop = list.scrollHeight
    }
  }, [last?.id, last?.authorId, accountId])

  return (
    <div className="support-history" ref={history} role="log" aria-label="История переписки" tabIndex={0}
      onScroll={(event) => {
        const list = event.currentTarget
        follow.current = list.scrollHeight - list.clientHeight - list.scrollTop < 50
      }}>
      {messages.map((message) => (
        <article key={message.id} className={message.authorId === accountId ? 'support-message own' : 'support-message'}>
          <div className="support-message-meta">
            <strong>{message.authorName}</strong>
            <time dateTime={message.sentAt}>{messageDate.format(new Date(message.sentAt))}</time>
          </div>
          {message.body && <p>{message.body}</p>}
          {message.attachment && (
            <Attachment path={path + '/attachments/' + message.attachment.id} file={message.attachment} />
          )}
        </article>
      ))}
    </div>
  )
}

function MessageComposer({ path, write, refresh }) {
  const key = useRef(null)
  const fileInput = useRef(null)
  const [body, setBody] = useState('')
  const [file, setFile] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  function selectFile(event) {
    const picked = event.target.files[0]
    key.current = null
    if (picked && (picked.size === 0 || picked.size > maxAttachmentSize)) {
      event.target.value = ''
      setFile(null)
      setError(picked.size === 0 ? 'Выберите непустой файл.' : 'Максимальный размер вложения — 10 МБ.')
      return
    }
    setError('')
    setFile(picked ?? null)
  }

  function removeFile() {
    fileInput.current.value = ''
    key.current = null
    setFile(null)
  }

  async function send(event) {
    event.preventDefault()
    if (!body.trim() && !file) return
    key.current ??= newKey()
    const payload = new FormData()
    payload.set('key', key.current)
    payload.set('body', body)
    if (file) payload.set('file', file)
    setBusy(true)
    setError('')
    try {
      await write(path + '/messages', 'POST', payload)
      setBody('')
      removeFile()
      refresh()
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="support-composer" onSubmit={send}>
      <label className="workspace-field">Сообщение
        <textarea rows={2} maxLength={4000} value={body} disabled={busy}
          onChange={(event) => { key.current = null; setBody(event.target.value) }} />
      </label>
      {error && <p className="workspace-error" role="alert">{error}</p>}
      <div className="support-composer-actions">
        <label className={'button button-secondary support-file-picker' + (busy ? ' disabled' : '')}>
          <Icon name="attach" size={18} />Прикрепить файл
          <input className="sr-only" type="file" ref={fileInput} onChange={selectFile} disabled={busy}
            aria-describedby="support-file-limit" />
        </label>
        <small id="support-file-limit">До 10 МБ</small>
        <button type="submit" className="button button-dark" disabled={busy || (!body.trim() && !file)}>
          {busy ? 'Отправляем…' : 'Отправить'}
        </button>
      </div>
      {file && (
        <div className="support-picked-file">
          <Icon name="file" size={17} />
          <span>{file.name} · {formatFileSize(file.size)}</span>
          <button type="button" className="workspace-link" onClick={removeFile} disabled={busy}
            aria-label="Убрать выбранный файл"><Icon name="close" size={16} /></button>
        </div>
      )}
    </form>
  )
}

function Conversation({ request, user, write, refresh, revision }) {
  const path = requestsPath + '/' + request.id
  const history = useApiList(path, revision)
  const master = user.role === 'MASTER'
  const inaccessible = history.errorStatus === 401 || history.errorStatus === 403 || history.errorStatus === 404

  return (
    <section className="workspace-card support-conversation" aria-labelledby="conversation-title">
      <div className="support-conversation-heading">
        <h2 id="conversation-title">{request.subject}</h2>
        <p>{master ? 'Покупатель · ' + request.customerName
          : request.masterName ? 'Мастер · ' + request.masterName : 'В ожидании мастера'}</p>
      </div>
      {!inaccessible && history.data.messages && (
        <ConversationHistory messages={history.data.messages} accountId={user.id} path={path} />
      )}
      <ListFeedback {...history} onRetry={refresh} />
      {!inaccessible && <MessageComposer path={path} write={write} refresh={refresh} />}
    </section>
  )
}

export default function SupportPage({ user, write, requestId, creating }) {
  const [revision, setRevision] = useState(0)
  const master = user.role === 'MASTER'
  const route = master ? '#master' : '#support'
  const requests = useApiList(requestsPath, revision)
  const selected = requests.data.find((item) => item.id === requestId)
  const connection = useSupportLive(user.id, write, refresh)

  function refresh() {
    setRevision((value) => value + 1)
  }

  function href(id) {
    return route + '?request=' + id
  }

  function openRequest(request) {
    requests.update((items) => [request, ...items.filter((item) => item.id !== request.id)])
    refresh()
    window.location.hash = href(request.id)
  }

  let main
  if (creating && !master) {
    main = <NewRequest write={write} onOpened={openRequest} />
  } else if (selected && !requests.error) {
    main = master && !selected.masterId
      ? <ClaimRequest key={selected.id} request={selected} write={write} onOpened={openRequest} refresh={refresh} />
      : <Conversation key={selected.id} request={selected} user={user} write={write} refresh={refresh} revision={revision} />
  } else if (!requests.loading && !requests.error) {
    main = (
      <div className="workspace-card support-empty">
        <Icon name="chat" size={34} />
        <p>{requestId ? 'Обращение недоступно.' : requests.data.length ? 'Выберите обращение' : 'Здесь появится переписка'}</p>
      </div>
    )
  }

  return (
    <section className="container workspace support-page" aria-labelledby="support-title">
      <div className="workspace-heading">
        <div>
          <h1 id="support-title">{master ? 'Кабинет мастера' : 'Поддержка'}</h1>
          {connection !== 'connected' && (
            <p className="support-connection" role="status">
              {connection === 'connecting' ? 'Подключаем чат…' : 'Восстанавливаем связь с чатом…'}
            </p>
          )}
        </div>
        {!master && <a className="button button-dark" href="#support?new=1"><Icon name="add" size={18} />Новое обращение</a>}
      </div>
      <div className="support-layout">
        <aside className="workspace-card support-sidebar" aria-label="Обращения">
          <ListFeedback {...requests} onRetry={refresh}>
            {master && (
              <>
                <h2>В ожидании мастера</h2>
                <RequestList items={requests.data.filter((item) => !item.masterId)} selectedId={requestId}
                  master href={href} empty="Нет новых обращений." />
              </>
            )}
            <h2>Мои обращения</h2>
            <RequestList items={master ? requests.data.filter((item) => item.masterId) : requests.data}
              selectedId={requestId} master={master} href={href} empty="Пока нет обращений." />
          </ListFeedback>
        </aside>
        {main}
      </div>
    </section>
  )
}
