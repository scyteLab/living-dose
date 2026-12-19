import { describe, expect, it } from 'vitest'
import { checkFile, cleanMeta, sizeText, sortDocs, storagePath } from './records'

const file = (type, size) => ({ type, size })

describe('health records', () => {
  it('accepts photos and PDFs up to the limit', () => {
    expect(checkFile(file('application/pdf', 2_000_000), { demo: false })).toBeNull()
    expect(checkFile(file('image/jpeg', 11_000_000), { demo: false })).toBe('tooBig')
    expect(checkFile(file('image/jpeg', 2_000_000), { demo: true })).toBe('tooBigDemo')
    expect(checkFile(file('application/msword', 100), { demo: false })).toBe('type')
    expect(checkFile(null)).toBe('none')
  })

  it('cleans the form', () => {
    expect(cleanMeta({ kind: 'lab', title: '  Full blood count ', takenOn: '2026-12-01', note: '' })).toEqual({
      kind: 'lab',
      title: 'Full blood count',
      takenOn: '2026-12-01',
      note: null,
    })
    expect(cleanMeta({ kind: 'lab', title: ' ' })).toBeNull()
    expect(cleanMeta({ kind: 'xray', title: 'X' })).toBeNull()
    expect(cleanMeta({ kind: 'other', title: 'Letter', takenOn: 'yesterday' }).takenOn).toBeNull()
  })

  it('stores files in the member folder with a safe name', () => {
    expect(storagePath('u1', file('application/pdf', 1), 123)).toMatch(/^u1\/123-[a-z0-9]+\.pdf$/)
  })

  it('sorts by document date, newest first', () => {
    const docs = sortDocs([
      { id: 'a', takenOn: '2026-10-01', createdAt: '2026-12-10T00:00:00Z' },
      { id: 'b', takenOn: null, createdAt: '2026-12-01T00:00:00Z' },
      { id: 'c', takenOn: '2026-12-05', createdAt: '2026-12-05T00:00:00Z' },
    ])
    expect(docs.map((d) => d.id)).toEqual(['c', 'b', 'a'])
  })

  it('shows file sizes simply', () => {
    expect(sizeText(2_500_000)).toBe('2.4 MB')
    expect(sizeText(300)).toBe('1 KB')
  })
})
