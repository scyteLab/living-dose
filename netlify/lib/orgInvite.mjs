/**
 * Email invitations from an organisation to its employees (corporate wellness).
 * Pure functions, tested in netlify/lib/orgInvite.test.js.
 */
export const MAX_PER_SEND = 100
export const MAX_PER_DAY = 500
const EMAIL = /^[^\s@,;<>]+@[^\s@,;<>]+\.[a-z]{2,}$/i

/** Emails from pasted text (one per line, or separated by commas, spaces or semicolons). */
export function parseEmails(text) {
  const parts = String(text ?? '')
    .split(/[\s,;]+/)
    .map((s) => s.replace(/^<|>$/g, '').trim().toLowerCase())
    .filter(Boolean)
  const valid = [...new Set(parts.filter((p) => EMAIL.test(p)))]
  const invalid = [...new Set(parts.filter((p) => !EMAIL.test(p)))]
  return { valid, invalid }
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

export const joinLink = (site, code) => `${site}/account/organisation?code=${encodeURIComponent(code)}`

/** The invitation email. */
export function inviteEmail(org, site = 'https://livingdose.com.ng') {
  const link = joinLink(site, org.code)
  const subject = `${org.name} invites you to Living Dose`
  const lines = [
    `${org.name} has partnered with Living Dose to support your health: healthy Nigerian meal plans, a free health check, daily check-ins and access to dietitians and doctors.`,
    `Your health information stays private. ${org.name} only ever sees anonymous totals for the whole team, never anything about you.`,
  ]
  const html = `<!doctype html><html><body style="margin:0;background:#FAF8F3;font-family:Arial,Helvetica,sans-serif;color:#1E3318">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:28px 14px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:16px;border:1px solid #E6E0D3">
<tr><td style="padding:22px 26px 0;font-weight:bold;font-size:18px;color:#7CAF42">LIVING <span style="color:#F57F17">DOSE</span></td></tr>
<tr><td style="padding:14px 26px 0;font-size:20px;font-weight:bold">${esc(subject)}</td></tr>
${lines.map((l) => `<tr><td style="padding:10px 26px 0;font-size:15px;line-height:1.55">${esc(l)}</td></tr>`).join('\n')}
<tr><td style="padding:14px 26px 0;font-size:15px">Your organisation code: <strong style="font-size:17px;letter-spacing:1px">${esc(org.code)}</strong></td></tr>
<tr><td style="padding:20px 26px 26px"><a href="${esc(link)}" style="display:inline-block;background:#7CAF42;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:999px">Join with my work code</a></td></tr>
</table>
<p style="max-width:520px;font-size:12px;color:#5f6f58;line-height:1.5;padding:14px 10px 0">You're getting this because ${esc(org.name)} invited you. Joining is your choice, and you can leave at any time in Account → Organisation.</p>
</td></tr></table></body></html>`
  const text = `${subject}\n\n${lines.join('\n\n')}\n\nYour organisation code: ${org.code}\nJoin: ${link}\n\nJoining is your choice, and you can leave at any time in Account → Organisation.`
  return { subject, html, text }
}
