import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, CircleAlert, Headphones, MessageCircle, Mic, Phone, Send, ShieldCheck, Video, Wifi } from 'lucide-react'
import clsx from 'clsx'
import { CHAT_CLOSES_MIN, MAX_MESSAGE, listMessages, mergeMessage, roomState, sendMessage, startCall, subscribeMessages } from '@/lib/care/room'
import { formatLocale } from '@/i18n'
import styles from './ConsultationRoom.module.css'

const TYPE_ICON = { video: Video, voice: Phone, chat: MessageCircle }

function Chat({ appt, role, otherName, state, tall }) {
  const { t, i18n } = useTranslation('member')
  const [messages, setMessages] = useState([])
  const [loadError, setLoadError] = useState(null)
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState(null)
  const listRef = useRef(null)
  const fmt = new Intl.DateTimeFormat(formatLocale(i18n.language), { hour: 'numeric', minute: '2-digit' })

  useEffect(() => {
    let alive = true
    listMessages(appt.id)
      .then((list) => alive && setMessages((prev) => list.reduce(mergeMessage, prev)))
      .catch((e) => alive && setLoadError(e.kind ?? 'generic'))
    const stop = subscribeMessages(appt.id, (m) => setMessages((prev) => mergeMessage(prev, m)))
    return () => {
      alive = false
      stop()
    }
  }, [appt.id])

  // Keep the newest message in view
  useEffect(() => {
    const el = listRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages.length])

  const send = async (e) => {
    e?.preventDefault()
    if (!text.trim() || sending) return
    setSending(true)
    setSendError(null)
    try {
      const msg = await sendMessage(appt, role, text)
      setMessages((prev) => mergeMessage(prev, msg))
      setText('')
    } catch (err) {
      setSendError(err.kind ?? 'generic')
    } finally {
      setSending(false)
    }
  }

  const open = state === 'open'

  return (
    <section className={clsx(styles.chat, tall && styles.chatTall)} aria-labelledby="chat-h">
      <h2 id="chat-h" className={styles.panelTitle}>
        <MessageCircle size={18} strokeWidth={2} aria-hidden="true" />
        {t('room.chat')}
      </h2>
      <div ref={listRef} className={styles.messages} role="log" aria-live="polite" aria-label={t('room.chat')}>
        {loadError === 'notSetUp' ? (
          <p className={styles.emptyChat}>{t('room.chatNotSetUp')}</p>
        ) : messages.length === 0 ? (
          <p className={styles.emptyChat}>{open ? t('room.chatEmpty', { name: otherName }) : state === 'early' ? t('room.chatEarly') : t('room.chatNone')}</p>
        ) : (
          messages.map((m) => {
            const mine = m.role === role
            return (
              <div key={m.id} className={clsx(styles.bubble, mine ? styles.mine : styles.theirs)}>
                {!mine && <span className={styles.who}>{otherName}</span>}
                <p className={styles.text}>{m.body}</p>
                <time className={styles.time} dateTime={m.at}>
                  {fmt.format(new Date(m.at))}
                </time>
              </div>
            )
          })
        )}
      </div>

      {open ? (
        <form className={styles.composer} onSubmit={send}>
          <label htmlFor="chat-input" className="sr-only">
            {t('room.message')}
          </label>
          <textarea
            id="chat-input"
            rows={2}
            maxLength={MAX_MESSAGE}
            value={text}
            placeholder={t('room.placeholder')}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              // Enter sends; Shift + Enter makes a new line
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) send(e)
            }}
          />
          <button type="submit" className={styles.send} disabled={!text.trim() || sending} aria-label={t('room.send')}>
            <Send size={20} strokeWidth={2.2} aria-hidden="true" />
          </button>
        </form>
      ) : (
        <p className={styles.closedNote}>{state === 'early' ? t('room.chatOpensSoon') : t('room.chatClosed', { minutes: CHAT_CLOSES_MIN })}</p>
      )}
      {sendError && (
        <p className={styles.error} role="alert">
          {t(`room.sendErrors.${sendError}`)}
        </p>
      )}
    </section>
  )
}

function Call({ appt, state }) {
  const { t } = useTranslation('member')
  const [url, setUrl] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const voice = appt.type === 'voice'
  const Icon = voice ? Phone : Video

  const join = async () => {
    setBusy(true)
    setError(null)
    try {
      setUrl(await startCall(appt.id))
    } catch (err) {
      setError(err.kind ?? 'generic')
    } finally {
      setBusy(false)
    }
  }

  if (url) {
    return (
      <section className={styles.call} aria-label={voice ? t('room.voiceCall') : t('room.videoCall')}>
        <iframe
          className={styles.frame}
          src={url}
          title={voice ? t('room.voiceCall') : t('room.videoCall')}
          allow="camera; microphone; autoplay; display-capture; fullscreen"
        />
        <button type="button" className={styles.leave} onClick={() => setUrl(null)}>
          {t('room.leave')}
        </button>
      </section>
    )
  }

  return (
    <section className={clsx(styles.call, styles.callIdle)} aria-labelledby="call-h">
      <span className={styles.callIcon} aria-hidden="true">
        <Icon size={34} strokeWidth={1.8} />
      </span>
      <h2 id="call-h" className={styles.callTitle}>
        {voice ? t('room.voiceCall') : t('room.videoCall')}
      </h2>
      {state === 'open' ? (
        <>
          <button type="button" className={styles.joinButton} onClick={join} disabled={busy}>
            <Icon size={20} strokeWidth={2.2} aria-hidden="true" />
            {busy ? t('room.connecting') : voice ? t('room.startVoice') : t('room.startVideo')}
          </button>
          <ul className={styles.tips}>
            <li>
              <Wifi size={16} strokeWidth={2} aria-hidden="true" /> {t('room.tips.network')}
            </li>
            <li>
              <Headphones size={16} strokeWidth={2} aria-hidden="true" /> {t('room.tips.quiet')}
            </li>
            <li>
              <Mic size={16} strokeWidth={2} aria-hidden="true" /> {voice ? t('room.tips.mic') : t('room.tips.camera')}
            </li>
          </ul>
        </>
      ) : (
        <p className={styles.callNote}>{state === 'early' ? t('room.callEarly') : t('room.callEnded')}</p>
      )}
      {error && (
        <p className={styles.error} role="alert">
          {t(`room.callErrors.${error}`)}
        </p>
      )}
    </section>
  )
}

/**
 * The consultation room, for the member and the professional.
 * Chat consultations are all chat; video and voice ones have the call and a chat beside it.
 */
export default function ConsultationRoom({ appt, role, otherName, otherDetail, backTo, backLabel }) {
  const { t, i18n } = useTranslation('member')
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30_000)
    return () => window.clearInterval(id)
  }, [])

  const state = roomState(appt, now)
  const TypeIcon = TYPE_ICON[appt.type]
  const fmt = new Intl.DateTimeFormat(formatLocale(i18n.language), { hour: 'numeric', minute: '2-digit' })
  const status =
    state.chat === 'early'
      ? t('room.statusEarly', { time: fmt.format(state.opensAt) })
      : now < state.endsAt
        ? t('room.statusOpen', { time: fmt.format(state.endsAt) })
        : state.chat === 'open'
          ? t('room.statusOver')
          : t('room.statusClosed')

  return (
    <div className={styles.room}>
      <Link to={backTo} className={styles.back}>
        <ArrowLeft size={16} strokeWidth={2} aria-hidden="true" />
        {backLabel}
      </Link>

      <header className={styles.head}>
        <span className={styles.typeIcon} aria-hidden="true">
          <TypeIcon size={22} strokeWidth={2} />
        </span>
        <div className={styles.headText}>
          <h1 className={styles.title}>{t(`room.title.${appt.type}`, { name: otherName })}</h1>
          <p className={styles.sub}>
            {otherDetail && <span>{otherDetail} · </span>}
            <span className={clsx(styles.status, state.chat === 'open' && now < state.endsAt && styles.live)}>{status}</span>
          </p>
        </div>
      </header>

      <div className={clsx(styles.grid, appt.type === 'chat' && styles.gridChat)}>
        {appt.type !== 'chat' && <Call appt={appt} state={state.call} />}
        <Chat appt={appt} role={role} otherName={otherName} state={state.chat} tall={appt.type === 'chat'} />
      </div>

      <p className={styles.safety}>
        {role === 'member' ? (
          <>
            <CircleAlert size={16} strokeWidth={2} aria-hidden="true" /> {t('room.emergency')}
          </>
        ) : (
          <>
            <ShieldCheck size={16} strokeWidth={2} aria-hidden="true" /> {t('room.privacy')}
          </>
        )}
      </p>
    </div>
  )
}
