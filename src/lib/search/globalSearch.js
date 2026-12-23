/**
 * Global search (owner's document, section 4a): one box for services, recipes,
 * articles, shop products and professionals. Everything searched is already in the
 * app, so it runs instantly on the device with nothing sent to a server.
 * Events will join when community events exist.
 */
import { ARTICLES } from '@/data/articles'
import { PRODUCTS } from '@/data/products'
import { PROFESSIONALS } from '@/data/professionals'
import { RECIPES } from '@/data/recipes'
import { isRecipeHidden } from '@/lib/catalog/catalog'
import { articleText } from '@/lib/learn/content'

export const GROUPS = ['services', 'recipes', 'articles', 'products', 'professionals']

/**
 * The app's own tools, so "blood pressure" or "calories" finds the right page.
 * Keywords include everyday and Pidgin words people actually type.
 */
export const SERVICES = [
  { key: 'healthCheck', to: '/health-check', words: 'health check test risk score screening assessment quiz' },
  { key: 'checkin', to: '/check-in', words: 'daily check in blood pressure bp sugar glucose reading sleep feeling symptoms log' },
  { key: 'care', to: '/care', words: 'doctor dietitian nutritionist consultation appointment book video call chat professional expert' },
  { key: 'plan', to: '/plan', words: 'meal plan weekly menu what to eat shopping list food plan chop' },
  { key: 'scan', to: '/scan', words: 'snap scan photo plate camera calories food picture' },
  { key: 'diary', to: '/nutrition/diary', words: 'food diary log what i ate journal track meals drink' },
  { key: 'assistant', to: '/nutrition/assistant', words: 'ai assistant ask question chat nutrition advice help budget recipe idea' },
  { key: 'shop', to: '/shop', words: 'shop market buy order groceries foodstuff delivery basket meal pack' },
  { key: 'orders', to: '/orders', words: 'my orders delivery track order status' },
  { key: 'calculators', to: '/health/calculators', words: 'bmi calculator weight height calories water body fat waist' },
  {
    key: 'numbers',
    to: '/health/numbers',
    words: 'understand my numbers reading explain meaning blood pressure bp sugar glucose bmi waist pulse heart rate weight result normal high low worried',
  },
  { key: 'goals', to: '/health/goals', words: 'goals target lose weight steps reminders progress' },
  { key: 'records', to: '/health/records', words: 'records lab results documents upload report test result prescription' },
  { key: 'carePlans', to: '/care/plans', words: 'care plan follow up advice from doctor dietitian tasks' },
  { key: 'progress', to: '/progress', words: 'progress history chart streak results over time' },
  { key: 'water', to: '/challenges/water', words: 'water challenge drink hydration selfie' },
  { key: 'family', to: '/family', words: 'family helper parent child caregiver share invite' },
  { key: 'community', to: '/community', words: 'community group forum post support people talk' },
  { key: 'learn', to: '/learn', words: 'learn articles library read education tips recipes' },
  { key: 'screenings', to: '/screenings', words: 'screening mobile clinic health day free check blood pressure sugar test community outreach' },
  { key: 'shuttle', to: '/shuttle-meds', words: 'shuttle meds emergency ambulance mobile clinic medicine delivery' },
  { key: 'account', to: '/account', words: 'account profile settings notifications language password email phone privacy' },
]

/** Lower case, no accents (so "Yoruba" finds "Yorùbá"). */
export const fold = (s) =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

function entries(serviceLabel) {
  return {
    services: SERVICES.map((s) => {
      const { title, body } = serviceLabel(s.key)
      return { group: 'services', id: s.key, to: s.to, title, summary: body, text: fold(`${title} ${body} ${s.words}`) }
    }),
    recipes: RECIPES.filter((r) => !isRecipeHidden(r.id)).map((r) => ({
      group: 'recipes',
      id: r.id,
      to: `/learn/recipes/${r.id}`,
      title: r.name,
      kcal: r.kcal,
      minutes: r.minutes,
      meal: r.meal,
      text: fold(`${r.name} ${r.meal} ${r.region} ${r.tags.join(' ')} ${r.ingredients.map((i) => i.name).join(' ')}`),
    })),
    articles: ARTICLES.map((a) => ({
      group: 'articles',
      id: a.slug,
      to: `/learn/${a.slug}`,
      title: a.title,
      summary: a.summary,
      text: fold(articleText(a)),
    })),
    products: PRODUCTS.filter((p) => !p.hidden).map((p) => ({
      group: 'products',
      id: p.id,
      to: `/shop/${p.id}`,
      title: p.name,
      summary: p.unit,
      price: p.price,
      inStock: p.available !== false,
      text: fold(`${p.name} ${p.category} ${p.unit} ${(p.tags ?? []).join(' ')} ${p.description ?? ''}`),
    })),
    professionals: PROFESSIONALS.map((p) => ({
      group: 'professionals',
      id: p.id,
      to: `/care/${p.id}`,
      title: p.name,
      summary: p.title,
      text: fold(`${p.name} ${p.title} ${p.specialty} ${p.languages.join(' ')} ${p.focus.join(' ')} ${p.bio}`),
    })),
  }
}

/** Words of the query, ignoring very short filler. */
export const queryWords = (query) =>
  fold(query)
    .split(/[^a-z0-9₦]+/)
    .filter((w) => w.length > 1 || /\d/.test(w))

/**
 * Every word must appear somewhere. Matches in the title count most,
 * then whole words, then parts of words.
 */
export function score(item, words, phrase) {
  const title = fold(item.title)
  let total = 0
  for (const w of words) {
    if (!item.text.includes(w) && !title.includes(w)) return 0
    if (title.includes(w)) total += 4
    if (new RegExp(`(^|[^a-z0-9])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(item.text)) total += 2
    else total += 1
  }
  if (title.startsWith(phrase)) total += 6
  else if (title.includes(phrase)) total += 3
  return total
}

/**
 * Search everything. `serviceLabel(key)` gives { title, body } in the reader's language.
 * Returns { total, groups: { services: [...], recipes: [...], ... } }, best first.
 */
export function searchAll(query, serviceLabel) {
  const words = queryWords(query)
  const empty = Object.fromEntries(GROUPS.map((g) => [g, []]))
  if (!words.length) return { total: 0, groups: empty }
  const phrase = fold(query).trim()
  const all = entries(serviceLabel)
  const groups = {}
  for (const g of GROUPS) {
    groups[g] = all[g]
      .map((item) => ({ item, s: score(item, words, phrase) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s || a.item.title.localeCompare(b.item.title))
      .map((x) => x.item)
  }
  return { total: GROUPS.reduce((n, g) => n + groups[g].length, 0), groups }
}
