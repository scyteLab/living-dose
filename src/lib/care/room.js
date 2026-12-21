/**
 * The consultation room: chat messages and joining a video or voice call.
 *
 * With Supabase: messages live in consultation_messages (migration 0020) and new
 * ones arrive through Supabase Realtime. Calls go through the "call" Netlify
 * function, which hands out a private Daily link.
 * Demo mode: messages are kept in this browser (other tabs see them too), and
 * calls can't start.
 */
import { isSupabaseConfigured, supabase } from '@/lib/supabase'

const remote = isSupabaseConfigured
export const MAX_MESSAGE = 2000
export const CHAT_OPENS_MIN = 10
export const CHAT_CLOSES_MIN = 30
export const CALL_CLOSES_MIN = 15

/**
 * Where the room stands for chat: 'early' (opens 10 minutes before), 'open',
 * or 'closed' (30 minutes after the end, or cancelled). Calls close 15 minutes after.
 */
export function roomState(appt, now = new Date()) {
  if (appt.status === 'cancelled' || appt.status === 'no_show') return { chat: 'closed', call: 'closed' }
  const start = new Date(appt.start).getTime()
  const t = now.getTime()
  const opens = start - CHAT_OPENS_MIN * 60_000
  const end = start + appt.minutes * 60_000
  const chat = t < opens ? 'early' : t <= end + CHAT_CLOSES_MIN * 60_000 ? 'open' : 'closed'
  const call = t < opens ? 'early' : t <= end + CALL_CLOSES_MIN * 60_000 ? 'open' : 'closed'
  return { chat, call, opensAt: new Date(opens), endsAt: new Date(end) }
}

export const cleanMessage = (text) => (typeof text === 'string' ? text.replace(/\s+$/g, '').replace(/^\s+/g, '').slice(0, MAX_MESSAGE) : '')

const fromRow = (r) => ({ id: String(r.id), role: r.sender_role, body: r.body, at: r.created_at })

// ---------- Demo mode: this browser only ----------
const demoKey = (apptId) => `ld.chat.${apptId}`
const DEMO_EVENT = 'ld-chat'
function readDemo(apptId) {
  try {
    return JSON.parse(window.localStorage.getItem(demoKey(apptId))) ?? []
  } catch {
    return []
  }
}

// ---------- Public API ----------
export async function listMessages(apptId) {
  if (!remote) return readDemo(apptId)
  const { data, error } = await supabase
    .from('consultation_messages')
    .select('*')
    .eq('appointment_id', apptId)
    .order('created_at', { ascending: true })
    .limit(500)
  if (error) throw Object.assign(new Error(error.message), { kind: error.code === '42P01' ? 'notSetUp' : 'generic' })
  return data.map(fromRow)
}

export async function sendMessage(appt, role, text) {
  const body = cleanMessage(text)
  if (!body) throw Object.assign(new Error('empty'), { kind: 'empty' })
  if (!remote) {
    const msg = { id: `m${Date.now()}${Math.random().toString(36).slice(2, 5)}`, role, body, at: new Date().toISOString() }
    window.localStorage.setItem(demoKey(appt.id), JSON.stringify([...readDemo(appt.id), msg].slice(-500)))
    window.dispatchEvent(new CustomEvent(DEMO_EVENT, { detail: appt.id }))
    return msg
  }
  const { data, error } = await supabase.from('consultation_messages').insert({ appointment_id: appt.id, sender_role: role, body }).select().single()
  if (error) throw Object.assign(new Error(error.message), { kind: /row-level security/i.test(error.message) ? 'closed' : 'generic' })
  return fromRow(data)
}

/** Calls onMessage for each new message. Returns a function to stop listening. */
export function subscribeMessages(apptId, onMessage) {
  if (!remote) {
    const seen = new Set(readDemo(apptId).map((m) => m.id))
    const check = () => {
      for (const m of readDemo(apptId)) {
        if (seen.has(m.id)) continue
        seen.add(m.id)
        onMessage(m)
      }
    }
    const onStorage = (e) => e.key === demoKey(apptId) && check()
    const onLocal = (e) => e.detail === apptId && check()
    window.addEventListener('storage', onStorage)
    window.addEventListener(DEMO_EVENT, onLocal)
    return () => {
      window.removeEventListener('storage', onStorage)
      window.removeEventListener(DEMO_EVENT, onLocal)
    }
  }
  const channel = supabase
    .channel(`consult-${apptId}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'consultation_messages', filter: `appointment_id=eq.${apptId}` }, (payload) =>
      onMessage(fromRow(payload.new)),
    )
    .subscribe()
  return () => {
    supabase.removeChannel(channel)
  }
}

/** Add a message to a list once, in time order (sent and received copies can both arrive). */
export function mergeMessage(list, msg) {
  if (list.some((m) => m.id === msg.id)) return list
  return [...list, msg].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0))
}

/** A private link to join the video or voice call. */
export async function startCall(apptId) {
  if (!remote) throw Object.assign(new Error('demo'), { kind: 'demo' })
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  if (!token) throw Object.assign(new Error('signin'), { kind: 'signin' })
  let res
  try {
    res = await fetch('/.netlify/functions/call', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({ appointmentId: apptId }),
    })
  } catch {
    throw Object.assign(new Error('offline'), { kind: 'offline' })
  }
  const body = await res.json().catch(() => ({}))
  if (!res.ok) {
    const kind = { 'not-configured': 'notSetUp', 'too-early': 'early', closed: 'closed' }[body.error] ?? 'generic'
    throw Object.assign(new Error(body.error ?? 'call'), { kind })
  }
  return body.url
}
