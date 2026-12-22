/**
 * POST /.netlify/functions/assistant
 *   { messages: [{ role: 'user' | 'assistant', text }], context: { goals: [], language: 'en' | 'pcm' } }
 * → { reply, recipeIds, risk: 'none' | 'professional' | 'urgent' }
 *
 * Uses the same AI settings as the food scan (see netlify/functions/vision.mjs):
 *   GEMINI_API_KEY (free, from aistudio.google.com), optional GEMINI_MODEL,
 *   or ANTHROPIC_API_KEY, optional ANTHROPIC_MODEL, and AI_PROVIDER to choose.
 * Only signed-in members can use it, with a limit per member each hour.
 * Conversations are not stored here; they stay on the member's device.
 */
import { buildClaudeChat, buildGeminiChat, cleanAnswer, cleanContext, cleanMessages, dangerSigns } from '../lib/assistant.mjs'
import { geminiInput, toolInput } from '../lib/vision.mjs'

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })

const recent = new Map()
function allowed(key, limit = 30, windowMs = 60 * 60 * 1000) {
  const now = Date.now()
  const times = (recent.get(key) ?? []).filter((t) => now - t < windowMs)
  if (times.length >= limit) return false
  times.push(now)
  recent.set(key, times)
  return true
}

async function memberId(req) {
  const url = process.env.VITE_SUPABASE_URL
  const anon = process.env.VITE_SUPABASE_ANON_KEY
  if (!url || !anon) return 'demo'
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
  if (!token) return null
  const res = await fetch(`${url}/auth/v1/user`, { headers: { apikey: anon, Authorization: `Bearer ${token}` } }).catch(() => null)
  if (!res?.ok) return null
  return (await res.json().catch(() => null))?.id ?? null
}

function pickProvider() {
  const gemini = Boolean(process.env.GEMINI_API_KEY)
  const claude = Boolean(process.env.ANTHROPIC_API_KEY)
  const wanted = (process.env.AI_PROVIDER ?? '').toLowerCase()
  if (wanted === 'gemini' && gemini) return 'gemini'
  if (wanted === 'claude' && claude) return 'claude'
  return claude ? 'claude' : gemini ? 'gemini' : null
}

async function failed(name, res) {
  const detail = res ? await res.text().catch(() => '') : 'network'
  console.error(`assistant: ${name} API error`, res?.status, detail.slice(0, 300))
  return undefined
}

async function askGemini(messages, context) {
  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash'
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY, 'content-type': 'application/json' },
    body: JSON.stringify(buildGeminiChat(messages, context)),
  }).catch(() => null)
  if (!res?.ok) return failed('Gemini', res)
  return geminiInput(await res.json())
}

async function askClaude(messages, context) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify(buildClaudeChat(messages, context, process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5')),
  }).catch(() => null)
  if (!res?.ok) return failed('Claude', res)
  return toolInput(await res.json())
}

export default async (req) => {
  if (req.method !== 'POST') return json({ error: 'method-not-allowed' }, 405)
  const provider = pickProvider()
  if (!provider) return json({ error: 'not-configured' }, 503)

  const who = await memberId(req)
  if (!who) return json({ error: 'not-signed-in' }, 401)

  let body
  try {
    body = await req.json()
  } catch {
    return json({ error: 'bad-request' }, 400)
  }
  const messages = cleanMessages(body?.messages)
  if (!messages) return json({ error: 'bad-request' }, 400)
  const context = cleanContext(body?.context)
  const lastText = messages.at(-1).text

  // An emergency gets the emergency message straight away, even if the hourly limit is reached
  if (!allowed(who)) {
    if (dangerSigns(lastText)) return json({ reply: '', recipeIds: [], risk: 'urgent' })
    return json({ error: 'slow-down' }, 429)
  }

  const raw = await (provider === 'gemini' ? askGemini(messages, context) : askClaude(messages, context))
  const answer = raw === undefined ? null : cleanAnswer(raw, lastText)
  if (!answer) {
    if (dangerSigns(lastText)) return json({ reply: '', recipeIds: [], risk: 'urgent' })
    return json({ error: 'ai-unavailable' }, 502)
  }
  return json(answer)
}
