import { describe, expect, it } from 'vitest'
import { fold, queryWords, searchAll, SERVICES } from './globalSearch'

const label = (key) => ({ title: key, body: '' })
const ids = (list) => list.map((x) => x.id)

describe('global search', () => {
  it('finds nothing for an empty or filler query', () => {
    expect(searchAll('', label).total).toBe(0)
    expect(searchAll('  a ', label).total).toBe(0)
  })

  it('folds accents and case', () => {
    expect(fold('Yorùbá ÈFỌ')).toBe('yoruba efo')
    expect(queryWords('Moi-moi, BEANS!')).toEqual(['moi', 'moi', 'beans'])
  })

  it('finds recipes, products and articles about a food, best match first', () => {
    const r = searchAll('moi moi', label)
    expect(r.groups.recipes[0].title.toLowerCase()).toContain('moi moi')
    expect(r.total).toBeGreaterThan(1)
  })

  it('finds the right tool from everyday words', () => {
    expect(ids(searchAll('blood pressure', label).groups.services)).toContain('checkin')
    expect(ids(searchAll('bmi', label).groups.services)[0]).toBe('calculators')
    expect(ids(searchAll('doctor', label).groups.services)).toContain('care')
  })

  it('finds professionals by focus, language and name, ignoring accents', () => {
    expect(ids(searchAll('pregnancy', label).groups.professionals)).toContain('amina-bello')
    expect(ids(searchAll('yoruba', label).groups.professionals)).toContain('funmi-adeyemi')
    expect(ids(searchAll('Funmi', label).groups.professionals)).toEqual(['funmi-adeyemi'])
  })

  it('needs every word to match', () => {
    const r = searchAll('funmi kidney', label)
    expect(r.groups.professionals).toEqual([])
  })

  it('links every service to a page', () => {
    for (const s of SERVICES) expect(s.to).toMatch(/^\//)
    expect(new Set(SERVICES.map((s) => s.key)).size).toBe(SERVICES.length)
  })
})
