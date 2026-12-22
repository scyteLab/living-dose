/**
 * The in-app inbox behind the bell: order updates, consultation reminders and
 * follow-ups. The server writes them (netlify/functions/notify-updates.mjs);
 * members read them and mark them read (migration 0024).
 * Demo mode keeps a small list in this browser.
 */
import { useCallback, useEffect, useSyncExternalStore } from 'react'
import { isSupabaseConfigured, supabase } from '@/lib/supabase'

const remote = isSupabaseConfigured
const demoKey = (userId) => `ld.inbox.${userId}`

// One shared copy, so the bell and the inbox page always agree
let state = { userId: null, items: null }
const listeners = new Set()
const emit = () => listeners.forEach((l) => l())
const subscribe = (l) => (listeners.add(l), () => listeners.delete(l))

export const unreadCount = (items) => (items ?? []).filter((n) => !n.readAt).length

function demoItems(userId) {
  try {
    const saved = JSON.parse(window.localStorage.getItem(demoKey(userId)))
    if (Array.isArray(saved)) return saved
  } catch {
    // fall through to the welcome note
  }
  const welcome = [
    {
      id: 'welcome',
      kind: 'welcome',
      title: 'Welcome to your inbox',
      body: 'Order updates, consultation reminders and follow-ups will appear here.',
      url: '/account/notifications',
      createdAt: new Date().toISOString(),
      readAt: null,
    },
  ]
  window.localStorage.setItem(demoKey(userId), JSON.stringify(welcome))
  return welcome
}

const fromRow = (r) => ({ id: r.id, kind: r.kind, title: r.title, body: r.body, url: r.url, createdAt: r.created_at, readAt: r.read_at })

export async function loadInbox(userId) {
  if (!userId) return []
  if (!remote) return demoItems(userId)
  const { data, error } = await supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(50)
  if (error) throw error
  return data.map(fromRow)
}

/** Mark some (ids) or all (no ids) as read. */
export async function markRead(userId, ids) {
  const at = new Date().toISOString()
  const apply = (items) => items.map((n) => (!n.readAt && (!ids || ids.includes(n.id)) ? { ...n, readAt: at } : n))
  if (state.userId === userId && state.items) {
    state = { ...state, items: apply(state.items) }
    emit()
  }
  if (!remote) {
    window.localStorage.setItem(demoKey(userId), JSON.stringify(apply(demoItems(userId))))
    return
  }
  await supabase.rpc('mark_notifications_read', { p_ids: ids ?? null })
}

async function refresh(userId) {
  try {
    const items = await loadInbox(userId)
    state = { userId, items }
  } catch {
    if (state.userId !== userId) state = { userId, items: [] }
  }
  emit()
}

/** The member's notifications, kept fresh (on open, every 2 minutes, and when the app comes back to the front). */
export function useInbox(userId) {
  const snap = useSyncExternalStore(subscribe, () => state)
  useEffect(() => {
    if (!userId) return undefined
    refresh(userId)
    const timer = setInterval(() => refresh(userId), 120_000)
    const onShow = () => document.visibilityState === 'visible' && refresh(userId)
    document.addEventListener('visibilitychange', onShow)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onShow)
    }
  }, [userId])
  const items = snap.userId === userId ? snap.items : null
  const read = useCallback((ids) => markRead(userId, ids), [userId])
  return { items, unread: unreadCount(items), markRead: read, refresh: () => refresh(userId) }
}
