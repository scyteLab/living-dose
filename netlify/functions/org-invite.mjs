/**
 * POST /.netlify/functions/org-invite   { emails: "one@x.com, two@y.com ..." }
 * For organisation administrators: emails each address an invitation with the join code.
 * Skips anyone invited in the last 7 days. Limits: 100 per send, 500 a day per organisation.
 * Needs SUPABASE_SERVICE_ROLE_KEY, VITE_SUPABASE_URL and RESEND_API_KEY (see notify-updates.mjs).
 */
import { createClient } from '@supabase/supabase-js'
import { inviteEmail, MAX_PER_DAY, MAX_PER_SEND, parseEmails } from '../lib/orgInvite.mjs'
import { sendEmail } from './notify-updates.mjs'

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })

export async function runInvites(db, orgId, text, { send = sendEmail, site = 'https://livingdose.com.ng', now = new Date() } = {}) {
  const { data: org } = await db.from('organisations').select('id, name, code, active').eq('id', orgId).maybeSingle()
  if (!org?.active) return { error: 'not-allowed', status: 403 }
  const { valid, invalid } = parseEmails(text)
  if (!valid.length) return { error: 'no-emails', status: 400, invalid }
  if (valid.length > MAX_PER_SEND) return { error: 'too-many', status: 400 }

  const dayAgo = new Date(now.getTime() - 86_400_000).toISOString()
  const weekAgo = new Date(now.getTime() - 7 * 86_400_000).toISOString()
  const [{ data: today }, { data: recent }] = await Promise.all([
    db.from('org_invites').select('email').eq('org_id', orgId).gte('sent_at', dayAgo),
    db.from('org_invites').select('email').eq('org_id', orgId).gte('sent_at', weekAgo).in('email', valid),
  ])
  const already = new Set((recent ?? []).map((r) => r.email))
  const toSend = valid.filter((e) => !already.has(e))
  if ((today ?? []).length + toSend.length > MAX_PER_DAY) return { error: 'daily-limit', status: 429 }

  const mail = inviteEmail(org, site)
  const sent = []
  const failed = []
  for (const email of toSend) {
    if (await send(email, mail)) {
      sent.push(email)
      await db.from('org_invites').upsert({ org_id: orgId, email, sent_at: now.toISOString() }, { onConflict: 'org_id,email' })
    } else failed.push(email)
  }
  return { sent: sent.length, skipped: already.size, failed: failed.length, invalid }
}

export default async (req) => {
  if (req.method !== 'POST') return json({ error: 'method' }, 405)
  const url = process.env.VITE_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key || !process.env.RESEND_API_KEY) return json({ error: 'not-configured' }, 503)
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
  if (!token) return json({ error: 'not-signed-in' }, 401)
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data: auth } = await db.auth.getUser(token)
  const app = auth?.user?.app_metadata ?? {}
  if (app.role !== 'org_admin' || !app.org_id) return json({ error: 'not-allowed' }, 403)
  let body
  try {
    body = await req.json()
  } catch {
    return json({ error: 'bad-request' }, 400)
  }
  const result = await runInvites(db, app.org_id, body?.emails, { site: process.env.SITE_URL || 'https://livingdose.com.ng' })
  return json(result, result.status ?? 200)
}
