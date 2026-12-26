/**
 * Finding foods by the names people actually use ("eba", "iru", "titus"), for
 * "What's in my kitchen" and "Leave out another food".
 */
import { INGREDIENTS, INGREDIENTS_BY_ID } from '@/data/ingredients'

const ALIASES = {
  eba: ['garri'],
  amala: ['yam-flour'],
  elubo: ['yam-flour'],
  akpu: ['fufu'],
  ogi: ['pap'],
  akamu: ['pap'],
  koko: ['pap'],
  efo: ['spinach'],
  'efo tete': ['spinach'],
  tatashe: ['pepper-mix'],
  pepper: ['pepper-mix'],
  'scotch bonnet': ['pepper-mix'],
  'ata rodo': ['pepper-mix'],
  iru: ['locust-beans'],
  dawadawa: ['locust-beans'],
  ogiri: ['ogiri'],
  groundnut: ['groundnuts'],
  peanut: ['groundnuts'],
  'peanut butter': ['groundnut-paste'],
  meat: ['beef', 'goat'],
  'red meat': ['beef', 'goat', 'pork'],
  'goat meat': ['goat'],
  fish: ['fish-fresh', 'catfish', 'fish-dried'],
  stockfish: ['fish-dried'],
  'smoked fish': ['fish-dried'],
  titus: ['fish-fresh'],
  mackerel: ['fish-fresh'],
  tilapia: ['fish-fresh'],
  croaker: ['fish-fresh'],
  beans: ['beans-brown', 'beans-white'],
  oloyin: ['beans-brown'],
  'honey beans': ['beans-brown'],
  'black eyed beans': ['beans-white'],
  rice: ['rice', 'ofada-rice', 'brown-rice'],
  potato: ['irish-potato', 'sweet-potato'],
  plantain: ['plantain-unripe', 'plantain-ripe'],
  dodo: ['plantain-ripe'],
  maggi: ['stock-cube'],
  knorr: ['stock-cube'],
  cube: ['stock-cube'],
  seasoning: ['stock-cube'],
  'groundnut oil': ['veg-oil'],
  oil: ['veg-oil'],
  cabbage: ['mixed-veg'],
  'green pepper': ['mixed-veg'],
  bread: ['wholewheat-bread'],
  spaghetti: ['wholewheat-spaghetti'],
  pasta: ['wholewheat-spaghetti'],
  wheat: ['wheat-flour', 'wholewheat-bread', 'wholewheat-wrap', 'wholewheat-spaghetti'],
  semo: ['wheat-flour'],
  'tomato paste': ['tomato'],
  zobo: ['hibiscus'],
  okro: ['okra'],
  egg: ['egg'],
  shrimp: ['prawns'],
  'shell fish': ['prawns', 'periwinkle', 'crayfish'],
  seafood: ['prawns', 'periwinkle', 'crayfish', 'fish-fresh', 'catfish', 'fish-dried', 'sardines'],
  yoghurt: ['yoghurt'],
  yogurt: ['yoghurt'],
  soya: ['soy-milk'],
  pumpkin: ['pumpkin'],
  'pumpkin leaves': ['ugu'],
  'fluted pumpkin': ['ugu'],
}

const norm = (s) =>
  String(s ?? '')
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
const singular = (w) => (w.length > 3 && w.endsWith('es') && !w.endsWith('ves') ? w.slice(0, -2) : w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w)

/** Ingredient ids that match what someone typed, best matches first. [] if none. */
export function matchFoods(text) {
  const q = norm(text)
  if (q.length < 2) return []
  const qs = q.split(' ').map(singular).join(' ')
  for (const key of [q, qs]) if (ALIASES[key]) return ALIASES[key]
  const hits = []
  for (const ing of INGREDIENTS) {
    const name = norm(ing.name)
    const words = name.split(' ').map(singular)
    if (ing.id === qs || name === q) return [ing.id]
    if (name.startsWith(q) || words.join(' ').startsWith(qs)) hits.push([0, ing.id])
    else if (words.includes(qs) || ing.id.split('-').includes(qs)) hits.push([1, ing.id])
    else if (q.length >= 4 && name.includes(q)) hits.push([2, ing.id])
  }
  return hits.sort((a, b) => a[0] - b[0]).map(([, id]) => id)
}

/** Foods to show as suggestions while typing. */
export function suggestFoods(text, exclude = [], limit = 8) {
  return matchFoods(text)
    .filter((id) => !exclude.includes(id))
    .slice(0, limit)
    .map((id) => INGREDIENTS_BY_ID[id])
}

export const foodName = (id) => INGREDIENTS_BY_ID[id]?.name ?? id
