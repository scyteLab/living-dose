/**
 * Health records: lab results, prescriptions, scans and doctors' letters.
 *
 * With Supabase: files go to the private "health-records" bucket in a folder named
 * after the member, and are opened with short-lived links. Needs migration 0018.
 * Demo mode (no Supabase): kept on this device as data URLs, smaller files only.
 */
import { isSupabaseConfigured, supabase } from '@/lib/supabase'

export const KINDS = ['lab', 'prescription', 'scan', 'letter', 'other']
export const MAX_BYTES = 10 * 1024 * 1024
const DEMO_MAX_BYTES = 1.5 * 1024 * 1024
export const ACCEPT = 'image/jpeg,image/png,image/webp,application/pdf'
const TYPES = ACCEPT.split(',')
const BUCKET = 'health-records'
const demoKey = (userId) => `ld.records.${userId}`

const remote = isSupabaseConfigured

/** Why a file can't be added, or null if it's fine. */
export function checkFile(file, { demo = !remote } = {}) {
  if (!file) return 'none'
  if (!TYPES.includes(file.type)) return 'type'
  if (file.size > (demo ? DEMO_MAX_BYTES : MAX_BYTES)) return demo ? 'tooBigDemo' : 'tooBig'
  return null
}

/** Clean up the form before saving. */
export function cleanMeta({ kind, title, takenOn, note }) {
  const t = (title ?? '').trim().slice(0, 120)
  if (!KINDS.includes(kind) || !t) return null
  const date = /^\d{4}-\d{2}-\d{2}$/.test(takenOn ?? '') ? takenOn : null
  return { kind, title: t, takenOn: date, note: (note ?? '').trim().slice(0, 500) || null }
}

/** A safe file name for storage: no spaces or odd characters, extension kept. */
export function storagePath(userId, file, now = Date.now()) {
  const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' }[file.type] ?? 'bin'
  const rand = Math.random().toString(36).slice(2, 8)
  return `${userId}/${now}-${rand}.${ext}`
}

const fromRow = (r) => ({
  id: r.id,
  kind: r.kind,
  title: r.title,
  takenOn: r.taken_on,
  note: r.note,
  path: r.file_path,
  mime: r.mime,
  size: r.size_bytes,
  shared: r.shared ?? true,
  createdAt: r.created_at,
})

/** Newest first: by the date on the document, then when it was added. */
export const sortDocs = (docs) =>
  [...docs].sort(
    (a, b) => (b.takenOn ?? b.createdAt.slice(0, 10)).localeCompare(a.takenOn ?? a.createdAt.slice(0, 10)) || b.createdAt.localeCompare(a.createdAt),
  )

// ---------- Demo mode ----------
function readDemo(userId) {
  try {
    return JSON.parse(window.localStorage.getItem(demoKey(userId))) ?? []
  } catch {
    return []
  }
}
function writeDemo(userId, docs) {
  window.localStorage.setItem(demoKey(userId), JSON.stringify(docs))
}
const asDataUrl = (file) =>
  new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result)
    r.onerror = () => reject(new Error('unreadable'))
    r.readAsDataURL(file)
  })

// ---------- Public API ----------
export async function listDocuments(userId) {
  if (!remote)
    return sortDocs(
      readDemo(userId).map((d) => {
        const doc = { ...d }
        delete doc.dataUrl
        return doc
      }),
    )
  const { data, error } = await supabase.from('health_documents').select('*').order('created_at', { ascending: false })
  if (error) throw Object.assign(new Error(error.message), { kind: error.code === '42P01' ? 'notSetUp' : 'generic' })
  return sortDocs(data.map(fromRow))
}

export async function uploadDocument(userId, file, meta) {
  const problem = checkFile(file)
  if (problem) throw Object.assign(new Error(problem), { kind: problem })
  const clean = cleanMeta(meta)
  if (!clean) throw Object.assign(new Error('meta'), { kind: 'meta' })
  const path = storagePath(userId, file)

  if (!remote) {
    const doc = { id: `doc-${Date.now().toString(36)}`, ...clean, path, mime: file.type, size: file.size, shared: true, createdAt: new Date().toISOString() }
    try {
      writeDemo(userId, [{ ...doc, dataUrl: await asDataUrl(file) }, ...readDemo(userId)])
    } catch {
      throw Object.assign(new Error('storage'), { kind: 'tooBigDemo' })
    }
    return doc
  }

  const up = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false })
  if (up.error) throw Object.assign(new Error(up.error.message), { kind: /bucket/i.test(up.error.message) ? 'notSetUp' : 'upload' })
  const { data, error } = await supabase
    .from('health_documents')
    .insert({ kind: clean.kind, title: clean.title, taken_on: clean.takenOn, note: clean.note, file_path: path, mime: file.type, size_bytes: file.size })
    .select()
    .single()
  if (error) {
    // Don't leave a file behind without its record
    await supabase.storage.from(BUCKET).remove([path])
    throw Object.assign(new Error(error.message), { kind: 'upload' })
  }
  return fromRow(data)
}

export async function removeDocument(userId, doc) {
  if (!remote) {
    writeDemo(
      userId,
      readDemo(userId).filter((d) => d.id !== doc.id),
    )
    return
  }
  const { error } = await supabase.from('health_documents').delete().eq('id', doc.id)
  if (error) throw Object.assign(new Error(error.message), { kind: 'generic' })
  await supabase.storage.from(BUCKET).remove([doc.path])
}

export async function setShared(userId, doc, shared) {
  if (!remote) {
    writeDemo(
      userId,
      readDemo(userId).map((d) => (d.id === doc.id ? { ...d, shared } : d)),
    )
    return
  }
  const { error } = await supabase.from('health_documents').update({ shared }).eq('id', doc.id)
  if (error) throw Object.assign(new Error(error.message), { kind: 'generic' })
}

/** A link to open the file. Real links last 5 minutes. */
export async function fileUrl(userId, doc) {
  if (!remote) return readDemo(userId).find((d) => d.id === doc.id)?.dataUrl ?? null
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(doc.path, 300)
  if (error) throw Object.assign(new Error(error.message), { kind: 'generic' })
  return data.signedUrl
}

/** For professionals: documents shared for one consultation. */
export async function sharedDocuments(appointmentId) {
  if (!remote) return []
  const { data, error } = await supabase.from('shared_documents').select('*').eq('appointment_id', appointmentId).order('created_at', { ascending: false })
  // Before migration 0018 the view doesn't exist: show nothing rather than fail
  if (error) return []
  return sortDocs(data.map(fromRow))
}

export const sizeText = (bytes) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`)
