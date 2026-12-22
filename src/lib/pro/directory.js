/**
 * The professionals directory.
 *  Live: only real, verified, active professionals from the server (registration details
 *        are never sent to the app). The fictional samples in src/data/professionals.js
 *        are not shown on the live site.
 *  Demo: the samples, plus anyone approved in this browser's demo console.
 * Pages keep importing PROFESSIONALS / PROFESSIONALS_BY_ID; this fills them in place.
 */
import { CONSULT_TYPES, PROFESSIONALS, PROFESSIONALS_BY_ID } from '@/data/professionals'
import { catalogChanged } from '@/lib/catalog/catalog'
import { isSupabaseConfigured, supabase } from '@/lib/supabase'

const CACHE = 'ld.pros.v1'
export const DEMO_PROS = 'ld.pros.demo'
const COLUMNS = 'id, name, title, specialty, years, languages, focus, types, fees, schedule, bio, education'

/** A professional from the server, in the app's shape. */
export function fromRow(r) {
  return {
    id: r.id,
    name: r.name,
    title: r.title,
    specialty: r.specialty,
    years: r.years ?? 0,
    languages: r.languages ?? [],
    focus: r.focus ?? [],
    types: r.types?.length ? r.types : CONSULT_TYPES,
    fees: r.fees ?? {},
    schedule: Object.fromEntries(Object.entries(r.schedule ?? {}).map(([d, h]) => [Number(d), h])),
    bio: r.bio ?? '',
    education: r.education ?? [],
    verified: true,
  }
}

/** Replace the directory with this list (in place, so existing imports see it). */
export function setDirectory(list) {
  PROFESSIONALS.splice(0, PROFESSIONALS.length, ...list)
  for (const k of Object.keys(PROFESSIONALS_BY_ID)) delete PROFESSIONALS_BY_ID[k]
  for (const p of list) PROFESSIONALS_BY_ID[p.id] = p
  catalogChanged()
}

const read = (key) => {
  try {
    return JSON.parse(window.localStorage.getItem(key))
  } catch {
    return null
  }
}

export async function refreshProfessionals() {
  const { data, error } = await supabase.from('professionals').select(COLUMNS).eq('active', true).not('verified_at', 'is', null).order('name')
  if (error) throw error
  const list = data.map(fromRow)
  window.localStorage.setItem(CACHE, JSON.stringify(list))
  setDirectory(list)
}

/** Called once at start-up. */
export function startProfessionals() {
  if (isSupabaseConfigured) {
    const cached = read(CACHE)
    setDirectory(Array.isArray(cached) ? cached : [])
    refreshProfessionals().catch(() => {})
    return
  }
  const approved = read(DEMO_PROS)
  if (Array.isArray(approved) && approved.length) setDirectory([...PROFESSIONALS.filter((p) => !approved.some((a) => a.id === p.id)), ...approved])
}
