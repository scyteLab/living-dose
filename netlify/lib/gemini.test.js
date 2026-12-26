import { describe, expect, it } from 'vitest'
import { callGemini, modelsToTry, problemOf, withThinking } from './gemini.mjs'

const reply = (text, extra = {}) => ({
  ok: true,
  status: 200,
  json: async () => ({ candidates: [{ content: { parts: [{ text: 'thinking…', thought: true }, { text }] }, ...extra }] }),
})
const fail = (status, detail) => ({ ok: false, status, text: async () => detail })
const env = { GEMINI_API_KEY: 'k' }

function fakeFetch(answers) {
  const calls = []
  const fn = async (url, init) => {
    const model = decodeURIComponent(url.split('/models/')[1].split(':')[0])
    calls.push({ model, body: JSON.parse(init.body) })
    const a = answers[model] ?? answers['*']
    return typeof a === 'function' ? a(JSON.parse(init.body)) : a
  }
  return { fn, calls }
}

describe('calling Gemini', () => {
  it('asks for low thinking, a long answer and no low temperature', () => {
    const b = withThinking({ generationConfig: { maxOutputTokens: 2000, temperature: 0.6 } })
    expect(b.generationConfig).toEqual({ maxOutputTokens: 8192, thinkingConfig: { thinkingLevel: 'low' } })
  })

  it('tries GEMINI_MODEL first, then current models', () => {
    expect(modelsToTry({ GEMINI_MODEL: 'gemini-3.5-flash' })[0]).toBe('gemini-3.5-flash')
    expect(modelsToTry({})[0]).toBe('gemini-3.8-flash')
  })

  it('moves on from a retired model and leaves out thought parts', async () => {
    const { fn, calls } = fakeFetch({ 'gemini-3.5-flash': fail(404, 'models/gemini-3.5-flash is not found'), '*': reply('{"reply":"Yes"}') })
    const r = await callGemini({ generationConfig: {} }, { env: { ...env, GEMINI_MODEL: 'gemini-3.5-flash' }, fetchImpl: fn })
    expect(r).toEqual({ text: '{"reply":"Yes"}', model: 'gemini-3.8-flash' })
    expect(calls.map((c) => c.model)).toEqual(['gemini-3.5-flash', 'gemini-3.8-flash'])
  })

  it('asks again without thinking when a model does not take it', async () => {
    const { fn, calls } = fakeFetch({
      '*': (body) => (body.generationConfig.thinkingConfig ? fail(400, 'Thinking level is not supported') : reply('{"reply":"ok"}')),
    })
    const r = await callGemini({ generationConfig: {} }, { env, fetchImpl: fn })
    expect(r.text).toBe('{"reply":"ok"}')
    expect(calls).toHaveLength(2)
  })

  it('stops and says why for a bad key or used-up quota', async () => {
    const quota = fakeFetch({ '*': fail(429, 'RESOURCE_EXHAUSTED') })
    expect((await callGemini({}, { env, fetchImpl: quota.fn })).problem).toBe('quota')
    expect(quota.calls).toHaveLength(1)
    const key = fakeFetch({ '*': fail(400, 'API key not valid. Please pass a valid API key.') })
    expect((await callGemini({}, { env, fetchImpl: key.fn })).problem).toBe('bad-key')
  })

  it('reports a cut-off answer', async () => {
    const { fn } = fakeFetch({ '*': { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [] }, finishReason: 'MAX_TOKENS' }] }) } })
    expect((await callGemini({}, { env, fetchImpl: fn })).problem).toBe('cut-off')
  })

  it('names problems plainly', () => {
    expect(problemOf(403, 'User location is not supported')).toBe('region-blocked')
    expect(problemOf(503, '')).toBe('google-down')
    expect(problemOf(undefined, '')).toBe('network')
  })
})
