/**
 * Walk-ins at a mobile clinic: someone without the app gets a Living Dose account on the spot
 * (their "digital profile"), so their results are waiting when they sign in with their email.
 * Pure functions, tested in netlify/lib/walkin.test.js.
 */
export const CLINIC_ROLES = ['admin', 'staff', 'health', 'support']
const EMAIL = /^[^\s@,;<>]+@[^\s@,;<>]+\.[a-z]{2,}$/i

export function checkWalkIn({ eventId, email, firstName }) {
  if (typeof eventId !== 'string' || !/^[0-9a-f-]{36}$/i.test(eventId)) return 'event'
  if (typeof email !== 'string' || !EMAIL.test(email.trim())) return 'email'
  if (typeof firstName !== 'string' || !firstName.trim() || firstName.trim().length > 40) return 'name'
  return null
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

export function welcomeEmail({ firstName, email, eventTitle }, site = 'https://livingdose.com.ng') {
  const link = `${site}/sign-in`
  const subject = 'Your Living Dose health profile is ready'
  const lines = [
    `Hello ${firstName}, thank you for coming to ${eventTitle}.`,
    `We've made you a free Living Dose account so your screening results stay with you. To see them, open Living Dose and sign in with this email address (${email}). We'll send you a code; there's no password to remember.`,
    'You can also book a dietitian or doctor, get meal plans that fit Nigerian food, and keep track of your health over time.',
  ]
  const html = `<!doctype html><html><body style="margin:0;background:#FAF8F3;font-family:Arial,Helvetica,sans-serif;color:#1E3318">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:28px 14px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:16px;border:1px solid #E6E0D3">
<tr><td style="padding:22px 26px 0;font-weight:bold;font-size:18px;color:#7CAF42">LIVING <span style="color:#F57F17">DOSE</span></td></tr>
<tr><td style="padding:14px 26px 0;font-size:20px;font-weight:bold">${esc(subject)}</td></tr>
${lines.map((l) => `<tr><td style="padding:10px 26px 0;font-size:15px;line-height:1.55">${esc(l)}</td></tr>`).join('\n')}
<tr><td style="padding:20px 26px 26px"><a href="${esc(link)}" style="display:inline-block;background:#7CAF42;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:999px">See my results</a></td></tr>
</table>
<p style="max-width:520px;font-size:12px;color:#5f6f58;line-height:1.5;padding:14px 10px 0">Didn't come to a Living Dose screening? Please ignore this email.</p>
</td></tr></table></body></html>`
  return { subject, html, text: `${subject}\n\n${lines.join('\n\n')}\n\nSee my results: ${link}` }
}
