/**
 * Saved assistant chats. Signed-in members' chats live in their account (tables
 * assistant_chats and assistant_messages, migration 0031), so they appear on every
 * device they sign in on. Demo mode keeps them in this browser.
 * A chat from before (one conversation kept on the device) is moved to the account
 * the first time, then removed from the device.
 */
import { isSupabaseConfigured, supabase } from '@/lib/supabase'
import { loadChat, clearChat } from './chat'

const remote = isSupabaseConfigured
const KEY = (userId) => `ld.assistant.chats.${userId}`
export const MAX_CHATS = 100
export const TITLE_MAX = 60

/** A chat's title from its first question: one line, cut at a word. */
export function titleFrom(text) {
  const line = String(text ?? '')
    .replace(/\s+/g, ' ')
    .trim()
  if (line.length <= TITLE_MAX) return line || 'New chat'
  const cut = line.slice(0, TITLE_MAX)
  return `${cut.slice(0, cut.lastIndexOf(' ') > 30 ? cut.lastIndexOf(' ') : TITLE_MAX).trim()}…`
}

/** Group chats for the list: today, yesterday, past 7 days, older. */
export function groupChats(chats, now = new Date()) {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const day = 86_400_000
  const groups = { today: [], yesterday: [], week: [], older: [] }
  for (const c of chats) {
    const at = new Date(c.updatedAt).getTime()
    groups[at >= start ? 'today' : at >= start - day ? 'yesterday' : at >= start - 7 * day ? 'week' : 'older'].push(c)
  }
  return Object.entries(groups)
    .filter(([, list]) => list.length)
    .map(([group, list]) => ({ group, chats: list }))
}

// ---------------------------------------------------------------- this browser (demo mode)
const readLocal = (userId) => {
  try {
    const list = JSON.parse(window.localStorage.getItem(KEY(userId)))
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}
const writeLocal = (userId, chats) => {
  try {
    window.localStorage.setItem(KEY(userId), JSON.stringify(chats.slice(0, MAX_CHATS)))
  } catch {
    /* storage full */
  }
}
const newId = () => (crypto.randomUUID ? crypto.randomUUID() : `c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`)

const fromMessageRow = (r) => ({ id: r.id, role: r.role, text: r.text, recipeIds: r.recipe_ids ?? [], risk: r.risk ?? 'none', at: r.created_at })

/** The member's chats, most recent first: [{ id, title, updatedAt }]. */
export async function listChats(userId) {
  if (!remote) return readLocal(userId).map(({ id, title, updatedAt }) => ({ id, title, updatedAt }))
  const { data, error } = await supabase.from('assistant_chats').select('id, title, updated_at').order('updated_at', { ascending: false }).limit(MAX_CHATS)
  if (error) throw error
  return data.map((c) => ({ id: c.id, title: c.title, updatedAt: c.updated_at }))
}

/** All messages in one chat, oldest first. */
export async function loadMessages(userId, chatId) {
  if (!remote) return readLocal(userId).find((c) => c.id === chatId)?.messages ?? []
  const { data, error } = await supabase.from('assistant_messages').select('*').eq('chat_id', chatId).order('created_at', { ascending: true }).limit(400)
  if (error) throw error
  return data.map(fromMessageRow)
}

/** Start a chat with its first question as the title. Returns { id, title, updatedAt }. */
export async function createChat(userId, firstQuestion) {
  const title = titleFrom(firstQuestion)
  if (!remote) {
    const chat = { id: newId(), title, updatedAt: new Date().toISOString(), messages: [] }
    writeLocal(userId, [chat, ...readLocal(userId)])
    return { id: chat.id, title, updatedAt: chat.updatedAt }
  }
  const { data, error } = await supabase.from('assistant_chats').insert({ title }).select('id, title, updated_at').single()
  if (error) throw error
  return { id: data.id, title: data.title, updatedAt: data.updated_at }
}

/** Save one message to a chat. */
export async function addMessage(userId, chatId, m) {
  const msg = { role: m.role, text: String(m.text).slice(0, 6000), recipeIds: (m.recipeIds ?? []).slice(0, 5), risk: m.risk ?? 'none' }
  if (!remote) {
    const now = new Date().toISOString()
    const chats = readLocal(userId)
    const chat = chats.find((c) => c.id === chatId)
    if (!chat) return
    chat.messages = [...(chat.messages ?? []), { ...msg, id: newId(), at: now }].slice(-400)
    chat.updatedAt = now
    writeLocal(userId, [chat, ...chats.filter((c) => c.id !== chatId)])
    return
  }
  const { error } = await supabase
    .from('assistant_messages')
    .insert({ chat_id: chatId, role: msg.role, text: msg.text, recipe_ids: msg.recipeIds, risk: msg.risk })
  if (error) throw error
}

export async function renameChat(userId, chatId, title) {
  const clean = titleFrom(title)
  if (!remote) {
    writeLocal(
      userId,
      readLocal(userId).map((c) => (c.id === chatId ? { ...c, title: clean } : c)),
    )
    return clean
  }
  const { error } = await supabase.from('assistant_chats').update({ title: clean }).eq('id', chatId)
  if (error) throw error
  return clean
}

export async function deleteChat(userId, chatId) {
  if (!remote) {
    writeLocal(
      userId,
      readLocal(userId).filter((c) => c.id !== chatId),
    )
    return
  }
  const { error } = await supabase.from('assistant_chats').delete().eq('id', chatId)
  if (error) throw error
}

export async function deleteAllChats(userId) {
  if (!remote) {
    writeLocal(userId, [])
    return
  }
  const { error } = await supabase.from('assistant_chats').delete().eq('user_id', userId)
  if (error) throw error
}

/** Move a conversation kept on this device (before chats were saved) into the account, once. */
export async function importDeviceChat(userId) {
  const old = loadChat(window.localStorage, userId).filter((m) => m.text && (m.role === 'user' || m.role === 'assistant'))
  if (!old.length) return false
  const first = old.find((m) => m.role === 'user')
  if (!first) {
    clearChat(window.localStorage, userId)
    return false
  }
  const chat = await createChat(userId, first.text)
  for (const m of old) await addMessage(userId, chat.id, m)
  clearChat(window.localStorage, userId)
  return true
}
