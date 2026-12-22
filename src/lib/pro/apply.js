/**
 * "Join as a professional" (owner's document, section 10a): register, submit credentials,
 * and set up a profile, consultation types, fees and availability.
 *  Live: the licence file goes to the private "credentials" bucket; the application to
 *        submit_pro_application (migration 0028). Staff verify it in Staff → Professionals.
 *  Demo: kept in this browser.
 */
import { CONSULT_TYPES, LANGUAGES, SPECIALTIES } from '@/data/professionals'
import { isSupabaseConfigured, supabase } from '@/lib/supabase'
import { unwrap } from '@/lib/serverError'

const remote = isSupabaseConfigured
export const DEMO_APPS = 'ld.proapps.demo'
export const FOCUS = [
  'diabetes',
  'weight',
  'heart',
  'hypertension',
  'kidney',
  'pregnancy',
  'children',
  'pcos',
  'general',
  'womens',
  'mens',
  'sports',
  'older',
  'anxiety',
  'depression',
  'stress',
  'relationships',
  'eating',
  'beginners',
  'strength',
]
export const DOC_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
export const DOC_MAX = 5 * 1024 * 1024
export const DAYS = [0, 1, 2, 3, 4, 5, 6]

export const blankApplication = (name = '') => ({
  name,
  title: '',
  specialty: 'dietitian',
  years: '',
  languages: ['English'],
  focus: [],
  types: ['video', 'voice', 'chat'],
  fees: { video: '', voice: '', chat: '' },
  schedule: { 0: [9, 17], 2: [9, 17], 4: [9, 17] },
  bio: '',
  education: '',
  registrationBody: '',
  registrationNumber: '',
  documentPath: '',
  documentName: '',
  consent: false,
})

/** Check the form. Returns { field: errorKey } (empty when ready). */
export function checkApplication(a) {
  const e = {}
  if (!a.name || a.name.trim().length < 3 || a.name.trim().length > 80) e.name = 'name'
  if (!a.title || a.title.trim().length < 3 || a.title.trim().length > 80) e.title = 'title'
  if (!SPECIALTIES.includes(a.specialty)) e.specialty = 'specialty'
  const years = Number(a.years)
  if (a.years === '' || !Number.isInteger(years) || years < 0 || years > 60) e.years = 'years'
  if (!a.languages?.length || a.languages.some((l) => !LANGUAGES.includes(l))) e.languages = 'languages'
  if ((a.focus ?? []).length > 6) e.focus = 'focus'
  if (!a.types?.length || a.types.some((t) => !CONSULT_TYPES.includes(t))) e.types = 'types'
  for (const t of a.types ?? []) {
    const fee = Number(a.fees?.[t])
    if (!(fee >= 1000 && fee <= 200000)) e.fees = 'fees'
  }
  const days = Object.entries(a.schedule ?? {})
  if (!days.length) e.schedule = 'schedule'
  for (const [d, [from, to]] of days) if (!DAYS.includes(Number(d)) || !(from >= 5 && to <= 23 && to > from)) e.schedule = 'hours'
  if (!a.bio || a.bio.trim().length < 40 || a.bio.trim().length > 600) e.bio = 'bio'
  if (!a.registrationBody || a.registrationBody.trim().length < 3) e.registrationBody = 'registrationBody'
  if (!a.registrationNumber || a.registrationNumber.trim().length < 2 || a.registrationNumber.trim().length > 40) e.registrationNumber = 'registrationNumber'
  if (!a.documentPath) e.document = 'document'
  if (!a.consent) e.consent = 'consent'
  return e
}

/** What the server receives. */
export function toPayload(a) {
  return {
    name: a.name.trim(),
    title: a.title.trim(),
    specialty: a.specialty,
    years: Number(a.years),
    languages: a.languages,
    focus: a.focus,
    types: CONSULT_TYPES.filter((t) => a.types.includes(t)),
    fees: Object.fromEntries(a.types.map((t) => [t, Math.round(Number(a.fees[t]))])),
    schedule: Object.fromEntries(Object.entries(a.schedule).map(([d, h]) => [String(d), h])),
    bio: a.bio.trim(),
    education: String(a.education ?? '')
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 5),
    registrationBody: a.registrationBody.trim(),
    registrationNumber: a.registrationNumber.trim(),
    documentPath: a.documentPath,
  }
}

/** Turn a saved application back into the form (to fix and resend). */
export function formFrom(saved) {
  const blank = blankApplication(saved.name)
  return {
    ...blank,
    name: saved.name ?? '',
    title: saved.title ?? '',
    specialty: saved.specialty ?? blank.specialty,
    years: saved.years == null ? '' : String(saved.years),
    languages: saved.languages ?? blank.languages,
    focus: saved.focus ?? [],
    types: saved.types ?? blank.types,
    fees: { ...blank.fees, ...Object.fromEntries(Object.entries(saved.fees ?? {}).map(([k, v]) => [k, String(v)])) },
    schedule: saved.schedule ?? blank.schedule,
    bio: saved.bio ?? '',
    education: (saved.education ?? []).join('\n'),
    registrationBody: saved.registrationBody ?? '',
    registrationNumber: saved.registrationNumber ?? '',
    documentPath: saved.documentPath ?? '',
    documentName: saved.documentPath ? saved.documentPath.split('/').pop() : '',
  }
}

/** Check a licence file before uploading. Returns an error key or null. */
export function checkDocument(file) {
  if (!file) return 'document'
  if (!DOC_TYPES.includes(file.type)) return 'docType'
  if (file.size > DOC_MAX) return 'docSize'
  return null
}

const readDemo = () => {
  try {
    return JSON.parse(window.localStorage.getItem(DEMO_APPS)) ?? []
  } catch {
    return []
  }
}
export const writeDemoApps = (list) => window.localStorage.setItem(DEMO_APPS, JSON.stringify(list))

/** The member's own application, or null. */
export async function myApplication(userId) {
  if (!remote) return readDemo().find((a) => a.userId === userId) ?? null
  const { data, error } = await supabase.from('pro_applications').select('*').eq('user_id', userId).maybeSingle()
  if (error) throw error
  if (!data) return null
  return {
    status: data.status,
    staffNote: data.staff_note,
    submittedAt: data.submitted_at,
    professionalId: data.professional_id,
    name: data.name,
    title: data.title,
    specialty: data.specialty,
    years: data.years,
    languages: data.languages,
    focus: data.focus,
    types: data.types,
    fees: data.fees,
    schedule: data.schedule,
    bio: data.bio,
    education: data.education,
    registrationBody: data.registration_body,
    registrationNumber: data.registration_number,
    documentPath: data.document_path,
  }
}

/** Upload the licence. Returns the stored path. */
export async function uploadDocument(userId, file) {
  const ext = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[file.type]
  const path = `${userId}/licence-${Date.now().toString(36)}.${ext}`
  if (!remote) return path
  const { error } = await supabase.storage.from('credentials').upload(path, file, { contentType: file.type, upsert: false })
  if (error) throw Object.assign(new Error('upload'), { kind: 'upload' })
  return path
}

export async function submitApplication(userId, a, email = '') {
  const payload = toPayload(a)
  if (remote) return unwrap(await supabase.rpc('submit_pro_application', { p: payload }))
  const list = readDemo().filter((x) => x.userId !== userId)
  writeDemoApps([
    ...list,
    { ...payload, id: `app-${Date.now().toString(36)}`, userId, email, status: 'submitted', submittedAt: new Date().toISOString(), staffNote: null },
  ])
}
