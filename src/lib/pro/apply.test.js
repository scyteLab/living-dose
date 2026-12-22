import { describe, expect, it } from 'vitest'
import { blankApplication, checkApplication, checkDocument, toPayload } from './apply'

const ready = () => ({
  ...blankApplication('Dr Ife Johnson'),
  title: 'Family doctor',
  specialty: 'doctor',
  years: '7',
  types: ['video', 'chat'],
  fees: { video: '10000', voice: '', chat: '6000' },
  bio: 'I help adults manage high blood pressure and diabetes with clear, practical advice.',
  education: 'MBBS\n\nFellowship in Family Medicine\n',
  registrationBody: 'Medical and Dental Council of Nigeria',
  registrationNumber: 'MDCN/R/12345',
  documentPath: 'u1/licence.pdf',
  consent: true,
})

describe('professional applications', () => {
  it('accepts a complete application', () => {
    expect(checkApplication(ready())).toEqual({})
  })

  it('points to every missing or wrong part', () => {
    const e = checkApplication({ ...blankApplication(''), fees: { video: '200' }, schedule: { 1: [18, 9] } })
    expect(Object.keys(e).sort()).toEqual(
      ['bio', 'consent', 'document', 'fees', 'name', 'registrationBody', 'registrationNumber', 'schedule', 'title', 'years'].sort(),
    )
  })

  it('needs a fee only for the consultation types offered', () => {
    expect(checkApplication(ready()).fees).toBeUndefined()
    expect(checkApplication({ ...ready(), types: ['video', 'voice', 'chat'] }).fees).toBe('fees')
  })

  it('sends a tidy payload', () => {
    const p = toPayload(ready())
    expect(p.fees).toEqual({ video: 10000, chat: 6000 })
    expect(p.types).toEqual(['video', 'chat'])
    expect(p.education).toEqual(['MBBS', 'Fellowship in Family Medicine'])
    expect(p.schedule).toEqual({ 0: [9, 17], 2: [9, 17], 4: [9, 17] })
    expect(p.years).toBe(7)
  })

  it('checks the licence file', () => {
    expect(checkDocument({ type: 'application/pdf', size: 1000 })).toBe(null)
    expect(checkDocument({ type: 'application/zip', size: 1000 })).toBe('docType')
    expect(checkDocument({ type: 'image/png', size: 6 * 1024 * 1024 })).toBe('docSize')
    expect(checkDocument(null)).toBe('document')
  })
})
