import { afterEach, describe, expect, it, vi } from 'vitest'

const answer = (text) => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }), { status: 200 })

describe('assistant function with Gemini', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  it('answers even when GEMINI_MODEL names a retired model, and the check page says which model works', async () => {
    vi.stubEnv('GEMINI_API_KEY', 'test')
    vi.stubEnv('GEMINI_MODEL', 'gemini-3.5-flash')
    vi.stubEnv('VITE_SUPABASE_URL', '')
    const tried = []
    vi.stubGlobal('fetch', async (url) => {
      const model = decodeURIComponent(url.split('/models/')[1].split(':')[0])
      tried.push(model)
      if (model === 'gemini-3.5-flash') return new Response('models/gemini-3.5-flash is not found', { status: 404 })
      return answer(JSON.stringify({ reply: 'Garri is filling; pair it with soup and vegetables.', recipe_ids: [], risk: 'none' }))
    })
    const { default: handler } = await import('./assistant.mjs')
    const post = await handler(
      new Request('http://x/a', { method: 'POST', body: JSON.stringify({ messages: [{ role: 'user', text: 'hello' }], context: { language: 'en' } }) }),
    )
    expect(post.status).toBe(200)
    expect((await post.json()).reply).toMatch(/Garri/)
    expect(tried.slice(0, 2)).toEqual(['gemini-3.5-flash', 'gemini-3.8-flash'])

    const get = await handler(new Request('http://x/a'))
    expect(await get.json()).toMatchObject({ ok: true, provider: 'gemini', model: 'gemini-3.8-flash' })
  })

  it('the check page explains a bad key', async () => {
    vi.stubEnv('GEMINI_API_KEY', 'wrong')
    vi.stubEnv('VITE_SUPABASE_URL', '')
    vi.stubGlobal('fetch', async () => new Response('API key not valid. Please pass a valid API key.', { status: 400 }))
    vi.resetModules()
    const { default: handler } = await import('./assistant.mjs')
    const body = await (await handler(new Request('http://x/a', { headers: { 'x-nf-client-connection-ip': '2' } }))).json()
    expect(body).toMatchObject({ ok: false, problem: 'bad-key' })
    expect(body.fix).toMatch(/aistudio/)
  })
})
