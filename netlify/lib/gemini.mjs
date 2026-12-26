/**
 * Calling Google's Gemini API, shared by the assistant and the food scan.
 *
 * Gemini model names change: older ones are retired and stop answering. So we try
 * the model set in GEMINI_MODEL first (if any), then current models in order, and
 * move on when a model is not found or retired. Gemini 3 models "think" before
 * answering, and that thinking uses up the answer length, so we ask for low thinking
 * and allow a long answer. Temperature stays at Google's default (1.0) as advised.
 */
export const GEMINI_MODELS = ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-3-flash-preview']
const URL = (model) => `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`

export function modelsToTry(env = process.env) {
  return [...new Set([env.GEMINI_MODEL, ...GEMINI_MODELS].filter(Boolean).map((m) => m.trim()))]
}

/** Add low thinking and a roomy answer limit to a request body. */
export function withThinking(body, { thinking = true, maxOutputTokens = 8192 } = {}) {
  const generationConfig = { ...body.generationConfig, maxOutputTokens: Math.max(maxOutputTokens, body.generationConfig?.maxOutputTokens ?? 0) }
  delete generationConfig.temperature
  if (thinking) generationConfig.thinkingConfig = { thinkingLevel: 'low' }
  else delete generationConfig.thinkingConfig
  return { ...body, generationConfig }
}

/** What went wrong, in words someone can act on. */
export function problemOf(status, detail = '') {
  const d = detail.toLowerCase()
  if (status === 404 || d.includes('not found') || d.includes('is not supported for generatecontent') || d.includes('deprecated') || d.includes('shut down'))
    return 'model-not-found'
  if (status === 400 && (d.includes('api key not valid') || d.includes('api_key_invalid'))) return 'bad-key'
  if (status === 403) return d.includes('location') || d.includes('region') ? 'region-blocked' : 'key-not-allowed'
  if (status === 429) return 'quota'
  if (status === 400 && d.includes('thinking')) return 'no-thinking'
  if (status >= 500) return 'google-down'
  return status ? `http-${status}` : 'network'
}

/**
 * The text Gemini answered (thought parts left out), or { problem, model, status }.
 * Tries each model in turn while the problem is the model itself.
 */
export async function callGemini(body, { env = process.env, fetchImpl = fetch } = {}) {
  let last = { problem: 'not-configured' }
  if (!env.GEMINI_API_KEY) return last
  for (const model of modelsToTry(env)) {
    let thinking = true
    for (let attempt = 0; attempt < 2; attempt++) {
      const res = await fetchImpl(URL(model), {
        method: 'POST',
        headers: { 'x-goog-api-key': env.GEMINI_API_KEY, 'content-type': 'application/json' },
        body: JSON.stringify(withThinking(body, { thinking })),
      }).catch(() => null)
      if (res?.ok) {
        const data = await res.json().catch(() => null)
        const candidate = data?.candidates?.[0]
        const text = (candidate?.content?.parts ?? [])
          .filter((p) => !p.thought)
          .map((p) => p.text ?? '')
          .join('')
          .trim()
        if (text) return { text, model }
        last = { problem: candidate?.finishReason === 'MAX_TOKENS' ? 'cut-off' : candidate?.finishReason === 'SAFETY' ? 'blocked' : 'empty', model }
        break
      }
      const detail = res ? await res.text().catch(() => '') : ''
      last = { problem: problemOf(res?.status, detail), model, status: res?.status ?? 0 }
      console.error(`gemini: ${model} failed`, res?.status, detail.slice(0, 300))
      // Some models don't take a thinking setting: ask again without it
      if (last.problem === 'no-thinking' && thinking) {
        thinking = false
        continue
      }
      break
    }
    // Only a missing or retired model is worth trying the next one for
    if (!['model-not-found', 'no-thinking', 'empty', 'cut-off'].includes(last.problem)) return last
  }
  return last
}

/** Parse Gemini's JSON answer, allowing for a ```json fence. */
export function parseJson(text) {
  try {
    return JSON.parse(String(text).replace(/^```(?:json)?\s*|\s*```$/g, ''))
  } catch {
    return null
  }
}
