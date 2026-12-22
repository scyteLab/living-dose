/**
 * The member side of the AI nutrition assistant.
 * The conversation is kept on this device only (localStorage), never on our server.
 * callAssistant returns:
 *   { status: 'ok', answer: { reply, recipeIds, risk } }
 *   { status: 'unavailable' }   no AI here yet (local development or no API key)
 *   { status: 'error', kind }   offline, slow-down, not-signed-in, ai-unavailable
 */
import { isSupabaseConfigured, supabase } from '@/lib/supabase'

const ENDPOINT = '/.netlify/functions/assistant'
const KEY = (userId) => `ld.assistant.${userId ?? 'guest'}`
export const MAX_SAVED = 40

export function loadChat(storage, userId) {
  try {
    const list = JSON.parse(storage.getItem(KEY(userId)))
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

export function saveChat(storage, userId, messages) {
  try {
    storage.setItem(KEY(userId), JSON.stringify(messages.slice(-MAX_SAVED)))
  } catch {
    // storage full or blocked: the chat still works for this visit
  }
}

export function clearChat(storage, userId) {
  try {
    storage.removeItem(KEY(userId))
  } catch {
    // nothing to clear
  }
}

/** Only the parts the server needs: role and text. */
export const toWire = (messages) => messages.filter((m) => m.text).map((m) => ({ role: m.role, text: m.text }))

/** Split a reply into paragraphs and "- " bullet lists for display. */
export function blocks(text) {
  const out = []
  for (const line of String(text).split('\n')) {
    const t = line.trim()
    if (!t) {
      out.push(null)
      continue
    }
    const bullet = /^[-*•]\s+/.test(t)
    const body = t.replace(/^[-*•]\s+/, '').replace(/\*\*(.+?)\*\*/g, '$1')
    const last = out.at(-1)
    if (bullet) {
      if (last?.type === 'list') last.items.push(body)
      else out.push({ type: 'list', items: [body] })
    } else if (last?.type === 'p') last.text += ` ${body}`
    else out.push({ type: 'p', text: body })
  }
  return out.filter(Boolean)
}

export async function callAssistant(messages, context) {
  const headers = { 'Content-Type': 'application/json' }
  if (isSupabaseConfigured) {
    const { data } = await supabase.auth.getSession()
    if (data?.session?.access_token) headers.Authorization = `Bearer ${data.session.access_token}`
  }
  let res
  try {
    res = await fetch(ENDPOINT, { method: 'POST', headers, body: JSON.stringify({ messages: toWire(messages), context }) })
  } catch {
    return { status: 'error', kind: 'offline' }
  }
  if (res.status === 404 || res.status === 503) return { status: 'unavailable' }
  const body = await res.json().catch(() => null)
  if (!res.ok || !body) return { status: 'error', kind: body?.error ?? 'ai-unavailable' }
  return { status: 'ok', answer: { reply: body.reply ?? '', recipeIds: body.recipeIds ?? [], risk: body.risk ?? 'none' } }
}
