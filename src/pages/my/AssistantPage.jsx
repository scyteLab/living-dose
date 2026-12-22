import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { AlertTriangle, Bot, ChefHat, Info, Phone, SendHorizontal, Stethoscope } from 'lucide-react'
import clsx from 'clsx'
import { HubHeader } from '@/components/member/Hub'
import hub from '@/components/member/Hub.module.css'
import styles from '@/components/member/Assistant.module.css'
import Button from '@/components/ui/Button'
import useAuth from '@/hooks/useAuth'
import useDocumentTitle from '@/hooks/useDocumentTitle'
import { RECIPES_BY_ID } from '@/data/recipes'
import { isRecipeHidden } from '@/lib/catalog/catalog'
import { blocks, callAssistant, clearChat, loadChat, saveChat } from '@/lib/assistant/chat'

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
        <div className={styles.alertActions}>
          <a href="tel:112" className={styles.call}>
            <Phone size={15} strokeWidth={2.4} aria-hidden="true" /> {t('assistant.urgent.call')}
          </a>
        </div>
      </div>
    )
  if (risk === 'professional')
    return (
      <div className={clsx(styles.alert, styles.pro)}>
        <span>{t('assistant.professional.body')}</span>
        <div className={styles.alertActions}>
          <Button to="/care" size="sm" variant="outline">
            <Stethoscope size={15} strokeWidth={2.2} aria-hidden="true" /> {t('assistant.professional.book')}
          </Button>
        </div>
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

/** My Nutrition → AI nutrition assistant: food questions, meal ideas, recipes and budgets. */
export default function AssistantPage() {
  const { t, i18n } = useTranslation('member')
  const ta = useTranslation('auth').t
  useDocumentTitle(t('assistant.title'))
  const { user } = useAuth()
  const userId = user?.id
  const goals = user?.user_metadata?.goals ?? []
  const [messages, setMessages] = useState(() => loadChat(window.localStorage, userId))
  const [params] = useSearchParams()
  const [draft, setDraft] = useState(() => (params.get('q') ?? '').slice(0, 1000))
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState(null)
  const [useGoals, setUseGoals] = useState(true)
  const endRef = useRef(null)
  const inputRef = useRef(null)

  useEffect(() => {
    saveChat(window.localStorage, userId, messages)
  }, [messages, userId])
  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: 'end', behavior: 'smooth' })
  }, [messages.length, busy])

  const ask = async (text) => {
    const question = text.trim()
    if (!question || busy) return
    const next = [...messages, { role: 'user', text: question }]
    setMessages(next)
    setDraft('')
    setProblem(null)
    setBusy(true)
    const language = i18n.language?.startsWith('pcm') ? 'pcm' : 'en'
    const result = await callAssistant(next, { goals: useGoals ? goals : [], language })
    setBusy(false)
    if (result.status === 'ok') {
      const { reply, recipeIds, risk } = result.answer
      setMessages((list) => [...list, { role: 'assistant', text: reply || t('assistant.urgent.fallback'), recipeIds, risk }])
    } else {
      setProblem(result.status === 'unavailable' ? 'unavailable' : result.kind)
      // Give the question back so it isn't lost
      setMessages((list) => list.slice(0, -1))
      setDraft(question)
    }
    inputRef.current?.focus()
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
  const restart = () => {
    clearChat(window.localStorage, userId)
    setMessages([])
    setProblem(null)
  }

  return (
    <div className={hub.page}>
      <HubHeader icon={Bot} tone="ember" title={t('assistant.title')} intro={t('assistant.intro')} />
      <div className={styles.wrap}>
        <p className={styles.note}>
          <Info size={16} strokeWidth={2.2} aria-hidden="true" />
          <span>{t('assistant.disclaimer')}</span>
        </p>

        {messages.length === 0 && (
          <div>
            <p className={hub.small}>{t('assistant.startersTitle')}</p>
            <div className={styles.starters}>
              {STARTERS.map((key) => (
                <button key={key} type="button" className={styles.starter} onClick={() => ask(t(`assistant.starters.${key}`))} disabled={busy}>
                  {t(`assistant.starters.${key}`)}
                </button>
              ))}
            </div>
          </div>
        )}

        <ol className={styles.chat} role="log" aria-live="polite" aria-label={t('assistant.logLabel')}>
          {messages.map((m, i) =>
            m.role === 'user' ? (
              <li key={i} className={clsx(styles.msg, styles.mine)}>
                <span className="sr-only">{t('assistant.you')}: </span>
                <div className={styles.bubble}>{m.text}</div>
              </li>
            ) : (
              <li key={i} className={clsx(styles.msg, styles.theirs)}>
                <span className="sr-only">{t('assistant.name')}: </span>
                {m.risk === 'urgent' && <Risk risk="urgent" />}
                <div className={styles.bubble}>
                  <Reply text={m.text} />
                </div>
                <Recipes ids={m.recipeIds ?? []} />
                {m.risk === 'professional' && <Risk risk="professional" />}
              </li>
            ),
          )}
          {busy && (
            <li className={clsx(styles.msg, styles.theirs)}>
              <div className={clsx(styles.bubble, styles.typing)} role="status" aria-label={t('assistant.thinking')}>
                <span />
                <span />
                <span />
              </div>
            </li>
          )}
        </ol>
        <div ref={endRef} />

        {problem && (
          <p className={styles.error} role="alert">
            {t(`assistant.errors.${problem}`, t('assistant.errors.ai-unavailable'))}
          </p>
        )}

        <form className={styles.composer} onSubmit={submit}>
          <div className={styles.inputRow}>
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
            <button type="submit" className={styles.send} disabled={busy || !draft.trim()} aria-label={t('assistant.send')}>
              <SendHorizontal size={19} strokeWidth={2.3} aria-hidden="true" />
            </button>
          </div>
          <div className={styles.composerFoot}>
            {goals.length > 0 ? (
              <label className={styles.check}>
                <input type="checkbox" checked={useGoals} onChange={(e) => setUseGoals(e.target.checked)} />
                {t('assistant.useGoals', { goals: goals.map((g) => ta(`about.goals.${g}`, { defaultValue: g })).join(', ') })}
              </label>
            ) : (
              <span>{t('assistant.private')}</span>
            )}
            {messages.length > 0 && (
              <button type="button" className={styles.linkButton} onClick={restart}>
                {t('assistant.newChat')}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  )
}
