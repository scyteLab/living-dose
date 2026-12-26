import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  AlertTriangle,
  ArrowUp,
  Check,
  ChefHat,
  Copy,
  History,
  Leaf,
  MessageSquare,
  MoreHorizontal,
  PanelLeftClose,
  Pencil,
  Phone,
  SquarePen,
  Stethoscope,
  Trash2,
  X,
} from 'lucide-react'
import clsx from 'clsx'
import styles from '@/components/member/AssistantApp.module.css'
import Button from '@/components/ui/Button'
import useAuth from '@/hooks/useAuth'
import useDocumentTitle from '@/hooks/useDocumentTitle'
import { RECIPES_BY_ID } from '@/data/recipes'
import { isRecipeHidden } from '@/lib/catalog/catalog'
import { blocks, callAssistant } from '@/lib/assistant/chat'
import { addMessage, createChat, deleteAllChats, deleteChat, groupChats, importDeviceChat, listChats, loadMessages, renameChat } from '@/lib/assistant/history'

const STARTERS = ['breakfast', 'budget', 'recipe', 'garri', 'kids']

function Reply({ text }) {
  return blocks(text).map((b, i) =>
    b.type === 'list' ? (
      <ul key={i}>
        {b.items.map((item, j) => (
          <li key={j}>{item}</li>
        ))}
      </ul>
    ) : (
      <p key={i}>{b.text}</p>
    ),
  )
}

function Risk({ risk }) {
  const { t } = useTranslation('member')
  if (risk === 'urgent')
    return (
      <div className={clsx(styles.alert, styles.urgent)} role="alert">
        <strong>
          <AlertTriangle size={17} strokeWidth={2.4} aria-hidden="true" /> {t('assistant.urgent.title')}
        </strong>
        <span>{t('assistant.urgent.body')}</span>
        <a href="tel:112" className={styles.call}>
          <Phone size={15} strokeWidth={2.4} aria-hidden="true" /> {t('assistant.urgent.call')}
        </a>
      </div>
    )
  if (risk === 'professional')
    return (
      <div className={clsx(styles.alert, styles.pro)}>
        <span>{t('assistant.professional.body')}</span>
        <Button to="/care" size="sm" variant="outline">
          <Stethoscope size={15} strokeWidth={2.2} aria-hidden="true" /> {t('assistant.professional.book')}
        </Button>
      </div>
    )
  return null
}

function Recipes({ ids }) {
  const { t } = useTranslation('member')
  const list = ids.map((id) => RECIPES_BY_ID[id]).filter((r) => r && !isRecipeHidden(r.id))
  if (!list.length) return null
  return (
    <ul className={styles.recipes} aria-label={t('assistant.recipesLabel')}>
      {list.map((r) => (
        <li key={r.id}>
          <Link to={`/learn/recipes/${r.id}`} className={styles.recipe}>
            <span className={styles.recipeIcon} aria-hidden="true">
              <ChefHat size={18} strokeWidth={2.2} />
            </span>
            <span>
              <span className={styles.recipeName}>{r.name}</span>
              <span className={styles.recipeMeta}>{t('assistant.recipeMeta', { kcal: r.kcal, minutes: r.minutes })}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

function CopyButton({ text }) {
  const { t } = useTranslation('member')
  const [done, setDone] = useState(false)
  return (
    <button
      type="button"
      className={styles.msgAction}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text)
          setDone(true)
          setTimeout(() => setDone(false), 2000)
        } catch {
          /* clipboard blocked */
        }
      }}
      aria-label={done ? t('assistant.copied') : t('assistant.copy')}
      title={done ? t('assistant.copied') : t('assistant.copy')}
    >
      {done ? <Check size={15} strokeWidth={2.4} aria-hidden="true" /> : <Copy size={15} strokeWidth={2.2} aria-hidden="true" />}
    </button>
  )
}

/** The list of saved chats: a side panel on large screens, a drawer on phones. */
function ChatList({ chats, activeId, onOpen, onNew, onRename, onDelete, onDeleteAll, onClose, loading }) {
  const { t } = useTranslation('member')
  const [menu, setMenu] = useState(null)
  const [editing, setEditing] = useState(null)
  const [name, setName] = useState('')
  return (
    <div className={styles.listInner}>
      <div className={styles.listHead}>
        <button type="button" className={styles.newChat} onClick={onNew}>
          <SquarePen size={18} strokeWidth={2.2} aria-hidden="true" />
          {t('assistant.newChat')}
        </button>
        {onClose && (
          <button type="button" className={styles.iconBtn} onClick={onClose} aria-label={t('assistant.closeChats')}>
            <X size={20} strokeWidth={2.2} aria-hidden="true" />
          </button>
        )}
      </div>
      <nav className={styles.listScroll} aria-label={t('assistant.chatsLabel')}>
        {loading ? (
          <p className={styles.listEmpty}>{t('assistant.loadingChats')}</p>
        ) : chats.length === 0 ? (
          <p className={styles.listEmpty}>{t('assistant.noChats')}</p>
        ) : (
          groupChats(chats).map(({ group, chats: list }) => (
            <div key={group} className={styles.group}>
              <p className={styles.groupTitle}>{t(`assistant.groups.${group}`)}</p>
              <ul>
                {list.map((c) => (
                  <li key={c.id} className={clsx(styles.chatItem, c.id === activeId && styles.chatOn)}>
                    {editing === c.id ? (
                      <form
                        className={styles.renameForm}
                        onSubmit={(e) => {
                          e.preventDefault()
                          onRename(c.id, name)
                          setEditing(null)
                        }}
                      >
                        <input
                          className={styles.renameInput}
                          value={name}
                          maxLength={60}
                          aria-label={t('assistant.renameLabel')}
                          onChange={(e) => setName(e.target.value)}
                          onBlur={() => setEditing(null)}
                          onKeyDown={(e) => e.key === 'Escape' && setEditing(null)}
                          autoFocus
                        />
                      </form>
                    ) : (
                      <>
                        <button type="button" className={styles.chatLink} onClick={() => onOpen(c.id)} aria-current={c.id === activeId ? 'page' : undefined}>
                          {c.title}
                        </button>
                        <button
                          type="button"
                          className={styles.chatMore}
                          aria-label={t('assistant.chatOptions', { title: c.title })}
                          aria-expanded={menu === c.id}
                          onClick={() => setMenu(menu === c.id ? null : c.id)}
                        >
                          <MoreHorizontal size={16} strokeWidth={2.2} aria-hidden="true" />
                        </button>
                        {menu === c.id && (
                          <div className={styles.menu} role="menu">
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setMenu(null)
                                setName(c.title)
                                setEditing(c.id)
                              }}
                            >
                              <Pencil size={15} strokeWidth={2.2} aria-hidden="true" /> {t('assistant.rename')}
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              className={styles.danger}
                              onClick={() => {
                                setMenu(null)
                                if (window.confirm(t('assistant.confirmDelete'))) onDelete(c.id)
                              }}
                            >
                              <Trash2 size={15} strokeWidth={2.2} aria-hidden="true" /> {t('assistant.delete')}
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))
        )}
      </nav>
      <div className={styles.listFoot}>
        <p>{t('assistant.synced')}</p>
        {chats.length > 0 && (
          <button type="button" className={styles.deleteAll} onClick={() => window.confirm(t('assistant.confirmDeleteAll')) && onDeleteAll()}>
            {t('assistant.deleteAll')}
          </button>
        )}
      </div>
    </div>
  )
}

/** My Nutrition → AI nutrition assistant: a full-screen chat, saved to the member's account. */
export default function AssistantPage() {
  const { t, i18n } = useTranslation('member')
  const ta = useTranslation('auth').t
  useDocumentTitle(t('assistant.title'))
  const { user } = useAuth()
  const userId = user?.id
  const firstName = user?.user_metadata?.firstName ?? ''
  const goals = user?.user_metadata?.goals ?? []
  const [params, setParams] = useSearchParams()
  const [chats, setChats] = useState([])
  const [chatsLoading, setChatsLoading] = useState(true)
  const [chatId, setChatId] = useState(() => params.get('chat'))
  const [messages, setMessages] = useState([])
  const [loadingChat, setLoadingChat] = useState(Boolean(params.get('chat')))
  const [draft, setDraft] = useState(() => (params.get('q') ?? '').slice(0, 1000))
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState(null)
  const [useGoals, setUseGoals] = useState(true)
  const [drawer, setDrawer] = useState(false)
  const [listOpen, setListOpen] = useState(true)
  const scrollRef = useRef(null)
  const inputRef = useRef(null)

  const refreshChats = useCallback(
    () =>
      listChats(userId)
        .then(setChats)
        .catch(() => {})
        .finally(() => setChatsLoading(false)),
    [userId],
  )

  // First visit: move any chat kept on this device into the account, then list chats.
  // Coming back to the tab (perhaps after chatting on another device) refreshes the list.
  useEffect(() => {
    if (!userId) return undefined
    importDeviceChat(userId)
      .catch(() => {})
      .finally(refreshChats)
    const onFocus = () => document.visibilityState === 'visible' && refreshChats()
    document.addEventListener('visibilitychange', onFocus)
    return () => document.removeEventListener('visibilitychange', onFocus)
  }, [userId, refreshChats])

  // Open the chat named in the address (so a chat can be bookmarked or reopened)
  useEffect(() => {
    if (!userId || !chatId) return undefined
    let alive = true
    loadMessages(userId, chatId)
      .then((list) => alive && setMessages(list))
      .catch(() => alive && setProblem('loadChat'))
      .finally(() => alive && setLoadingChat(false))
    return () => {
      alive = false
    }
  }, [userId, chatId])

  // Keep the newest message in view
  useEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTo?.({ top: el.scrollHeight, behavior: 'smooth' })
  }, [messages.length, busy])

  // The message box grows with the text, up to a limit
  useEffect(() => {
    const el = inputRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 220)}px`
  }, [draft])

  const openChat = (id) => {
    setDrawer(false)
    if (id === chatId) return
    setProblem(null)
    setMessages([])
    setLoadingChat(true)
    setChatId(id)
    setParams({ chat: id }, { replace: true })
  }
  const newChat = () => {
    setDrawer(false)
    setChatId(null)
    setMessages([])
    setProblem(null)
    setLoadingChat(false)
    setParams({}, { replace: true })
    inputRef.current?.focus()
  }

  const ask = async (text) => {
    const question = text.trim()
    if (!question || busy) return
    const userMsg = { role: 'user', text: question }
    const next = [...messages, userMsg]
    setMessages(next)
    setDraft('')
    setProblem(null)
    setBusy(true)
    const language = i18n.language?.startsWith('pcm') ? 'pcm' : 'en'
    const result = await callAssistant(next, { goals: useGoals ? goals : [], language })
    setBusy(false)
    if (result.status !== 'ok') {
      setProblem(result.status === 'unavailable' ? 'unavailable' : result.kind)
      // Give the question back so it isn't lost
      setMessages((list) => list.slice(0, -1))
      setDraft(question)
      inputRef.current?.focus()
      return
    }
    const { reply, recipeIds, risk } = result.answer
    const answer = { role: 'assistant', text: reply || t('assistant.urgent.fallback'), recipeIds, risk }
    setMessages((list) => [...list, answer])
    inputRef.current?.focus()

    // Save both to the account (a new chat is created with the first question)
    try {
      let id = chatId
      if (!id) {
        const chat = await createChat(userId, question)
        id = chat.id
        setChatId(id)
        setParams({ chat: id }, { replace: true })
        setChats((list) => [chat, ...list])
      }
      await addMessage(userId, id, userMsg)
      await addMessage(userId, id, answer)
      setChats((list) => {
        const found = list.find((c) => c.id === id)
        return found ? [{ ...found, updatedAt: new Date().toISOString() }, ...list.filter((c) => c.id !== id)] : list
      })
    } catch {
      setProblem('notSaved')
    }
  }

  const submit = (e) => {
    e.preventDefault()
    ask(draft)
  }
  const onKey = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      ask(draft)
    }
  }

  const list = (
    <ChatList
      chats={chats}
      activeId={chatId}
      loading={chatsLoading}
      onOpen={openChat}
      onNew={newChat}
      onRename={async (id, title) => {
        const clean = await renameChat(userId, id, title).catch(() => null)
        if (clean) setChats((l) => l.map((c) => (c.id === id ? { ...c, title: clean } : c)))
      }}
      onDelete={async (id) => {
        await deleteChat(userId, id).catch(() => {})
        setChats((l) => l.filter((c) => c.id !== id))
        if (id === chatId) newChat()
      }}
      onDeleteAll={async () => {
        await deleteAllChats(userId).catch(() => {})
        setChats([])
        newChat()
      }}
      onClose={drawer ? () => setDrawer(false) : undefined}
    />
  )

  const title = chats.find((c) => c.id === chatId)?.title
  const empty = !loadingChat && messages.length === 0
  const hour = new Date().getHours()
  const greeting = t(`assistant.greeting.${hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening'}${firstName ? '' : 'Plain'}`, { name: firstName })

  return (
    <div className={clsx(styles.app, !listOpen && styles.listHidden)}>
      <aside className={styles.side}>{list}</aside>

      {drawer && (
        <div className={styles.drawerWrap}>
          <button type="button" className={styles.scrim} aria-label={t('assistant.closeChats')} onClick={() => setDrawer(false)} />
          <aside className={styles.drawer} aria-label={t('assistant.chatsLabel')}>
            {list}
          </aside>
        </div>
      )}

      <section className={styles.main} aria-label={t('assistant.title')}>
        <header className={styles.top}>
          <button type="button" className={clsx(styles.iconBtn, styles.phoneOnly)} onClick={() => setDrawer(true)} aria-label={t('assistant.openChats')}>
            <History size={20} strokeWidth={2.2} aria-hidden="true" />
          </button>
          <button
            type="button"
            className={clsx(styles.iconBtn, styles.wideOnly)}
            onClick={() => setListOpen((v) => !v)}
            aria-label={listOpen ? t('assistant.hideChats') : t('assistant.openChats')}
            title={listOpen ? t('assistant.hideChats') : t('assistant.openChats')}
          >
            {listOpen ? <PanelLeftClose size={20} strokeWidth={2.2} aria-hidden="true" /> : <History size={20} strokeWidth={2.2} aria-hidden="true" />}
          </button>
          <div className={styles.topTitle}>
            <span className={styles.brandDot} aria-hidden="true">
              <Leaf size={14} strokeWidth={2.4} />
            </span>
            <h1>{title ?? t('assistant.title')}</h1>
          </div>
          <button type="button" className={styles.iconBtn} onClick={newChat} aria-label={t('assistant.newChat')} title={t('assistant.newChat')}>
            <SquarePen size={20} strokeWidth={2.2} aria-hidden="true" />
          </button>
        </header>

        <div className={styles.scroll} ref={scrollRef}>
          <div className={styles.column}>
            {loadingChat && <div className={styles.loading} role="status" aria-label={t('assistant.loadingChat')} />}

            {empty && (
              <div className={styles.welcome}>
                <span className={styles.welcomeMark} aria-hidden="true">
                  <Leaf size={28} strokeWidth={2} />
                </span>
                <h2 className={styles.greeting}>{greeting}</h2>
                <p className={styles.welcomeIntro}>{t('assistant.intro')}</p>
                <div className={styles.starters}>
                  {STARTERS.map((key) => (
                    <button key={key} type="button" className={styles.starter} onClick={() => ask(t(`assistant.starters.${key}`))} disabled={busy}>
                      <MessageSquare size={16} strokeWidth={2} aria-hidden="true" />
                      <span>{t(`assistant.starters.${key}`)}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <ol className={styles.log} role="log" aria-live="polite" aria-label={t('assistant.logLabel')}>
              {messages.map((m, i) =>
                m.role === 'user' ? (
                  <li key={m.id ?? i} className={styles.mine}>
                    <span className="sr-only">{t('assistant.you')}: </span>
                    <div className={styles.userBubble}>{m.text}</div>
                  </li>
                ) : (
                  <li key={m.id ?? i} className={styles.theirs}>
                    <span className={styles.avatar} aria-hidden="true">
                      <Leaf size={15} strokeWidth={2.4} />
                    </span>
                    <div className={styles.answer}>
                      <span className="sr-only">{t('assistant.name')}: </span>
                      {m.risk === 'urgent' && <Risk risk="urgent" />}
                      <div className={styles.answerText}>
                        <Reply text={m.text} />
                      </div>
                      <Recipes ids={m.recipeIds ?? []} />
                      {m.risk === 'professional' && <Risk risk="professional" />}
                      <div className={styles.msgActions}>
                        <CopyButton text={m.text} />
                      </div>
                    </div>
                  </li>
                ),
              )}
              {busy && (
                <li className={styles.theirs}>
                  <span className={clsx(styles.avatar, styles.avatarBusy)} aria-hidden="true">
                    <Leaf size={15} strokeWidth={2.4} />
                  </span>
                  <div className={styles.typing} role="status" aria-label={t('assistant.thinking')}>
                    <span />
                    <span />
                    <span />
                  </div>
                </li>
              )}
            </ol>
          </div>
        </div>

        <div className={styles.dock}>
          <div className={styles.column}>
            {problem && (
              <p className={styles.error} role="alert">
                {t(`assistant.errors.${problem}`, t('assistant.errors.ai-unavailable'))}
              </p>
            )}
            <form className={styles.composer} onSubmit={submit}>
              <label htmlFor="assistant-input" className="sr-only">
                {t('assistant.inputLabel')}
              </label>
              <textarea
                id="assistant-input"
                ref={inputRef}
                className={styles.input}
                rows={1}
                maxLength={1000}
                value={draft}
                placeholder={t('assistant.placeholder')}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={onKey}
              />
              <div className={styles.composerRow}>
                {goals.length > 0 ? (
                  <label className={clsx(styles.goalChip, useGoals && styles.goalOn)}>
                    <input type="checkbox" checked={useGoals} onChange={(e) => setUseGoals(e.target.checked)} />
                    {t('assistant.useGoals', { goals: goals.map((g) => ta(`about.goals.${g}`, { defaultValue: g })).join(', ') })}
                  </label>
                ) : (
                  <span />
                )}
                <button type="submit" className={styles.send} disabled={busy || !draft.trim()} aria-label={t('assistant.send')}>
                  <ArrowUp size={20} strokeWidth={2.6} aria-hidden="true" />
                </button>
              </div>
            </form>
            <p className={styles.fineprint}>{t('assistant.disclaimer')}</p>
          </div>
        </div>
      </section>
    </div>
  )
}
