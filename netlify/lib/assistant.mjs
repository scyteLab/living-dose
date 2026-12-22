/**
 * The AI nutrition assistant (owner's document, section 3c).
 * Pure functions (no network), tested in src/lib/assistant/assistant.test.js.
 * netlify/functions/assistant.mjs sends the request and runs the answer through
 * cleanAnswer before anything reaches the app.
 *
 * Safety, in two layers:
 *  1. The instructions tell the AI it gives general food and nutrition information only:
 *     no diagnosis, no medicine doses, and a referral to a professional when there's risk.
 *  2. Our own check (dangerSigns) looks for emergency words in what the member typed and
 *     shows the emergency message whatever the AI says.
 */
import { PRODUCTS } from '../../src/data/products.js'
import { RECIPES } from '../../src/data/recipes.js'

export const MAX_TURNS = 12
export const MAX_CHARS = 1000
const RISKS = ['none', 'professional', 'urgent']

const RECIPE_IDS = new Set(RECIPES.map((r) => r.id))

const RECIPE_LIST = RECIPES.map(
  (r) => `${r.id} | ${r.name} | ${r.meal} | ${r.kcal} kcal | cost ${r.cost}/3${r.tags?.length ? ` | ${r.tags.join(', ')}` : ''}`,
).join('\n')

const PRICE_LIST = PRODUCTS.filter((p) => p.category !== 'packs')
  .map((p) => `${p.name} (${p.unit}): ₦${p.price}`)
  .join('\n')

/** Words that mean "get help now", in English and Pidgin. Checked on the member's own words only. */
const DANGER = [
  /chest pain/i,
  /can'?t breathe|cannot breathe|difficulty breathing|short(ness)? of breath/i,
  /faint(ed|ing)?|pass(ed)? out|unconscious|collapse/i,
  /seizure|convuls/i,
  /stroke|face (is )?droop|slurred speech/i,
  /vomit(ing)? blood|blood in (my )?(stool|vomit)/i,
  /bleeding.*pregnan|pregnan.*bleeding/i,
  /suicid|kill myself|end my life|want to die/i,
  /overdose/i,
  /allergic reaction|swollen (throat|tongue)|anaphyla/i,
  /sugar (is |reading )?(very )?(high|low).*(confus|faint|drowsy)|hypo(glycaemia|glycemia)/i,
  /belle dey pain me well well|i wan die/i,
]

/** True when the member's latest message mentions an emergency sign. */
export function dangerSigns(text) {
  return typeof text === 'string' && DANGER.some((re) => re.test(text))
}

/** Keep the conversation short and plain: last MAX_TURNS turns, text only, trimmed. */
export function cleanMessages(messages) {
  if (!Array.isArray(messages)) return null
  const clean = messages
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.text === 'string' && m.text.trim())
    .slice(-MAX_TURNS)
    .map((m) => ({ role: m.role, text: m.text.trim().slice(0, MAX_CHARS) }))
  if (!clean.length || clean.at(-1).role !== 'user') return null
  return clean
}

/** What the member chose to share: goals (ids only) and language. Nothing else is accepted. */
export function cleanContext(context) {
  const goals = Array.isArray(context?.goals) ? context.goals.filter((g) => typeof g === 'string' && /^[a-z]{2,12}$/.test(g)).slice(0, 6) : []
  const language = context?.language === 'pcm' ? 'pcm' : 'en'
  return { goals, language }
}

export function systemPrompt({ goals, language }) {
  return `You are the Living Dose nutrition assistant, inside a Nigerian food, nutrition and preventive health app.
You help members understand food choices, suggest meal ideas, create simple recipes, adapt meals to a budget in naira, and answer general nutrition questions.
Focus on Nigerian and West African foods, markets and cooking, and give practical, affordable advice.

Rules you must always follow:
- You give general food and nutrition information only. You do not diagnose, you do not say what condition someone has, and you do not give medicine names, doses or changes to medicine.
- Never tell anyone to stop or change medicine or treatment their doctor gave.
- If the member describes symptoms, a medical condition, pregnancy concerns, a child who is unwell, or anything that needs personal medical judgement, answer the food part carefully and set risk to "professional" so the app offers a consultation with a dietitian or doctor.
- If anything sounds like an emergency (chest pain, trouble breathing, fainting, seizures, signs of stroke, heavy bleeding, thoughts of self-harm, a severe allergic reaction, very high or very low blood sugar with confusion), set risk to "urgent", tell them to get emergency help now (call 112 or go to the nearest hospital), and keep the rest short.
- Don't recommend supplements, herbal mixtures, detox teas or weight-loss products.
- Keep answers short and easy to read on a phone: at most about 150 words, short paragraphs or a few "- " bullet points. No tables, no headings.
- Prices in naira (₦). When budgeting, use the price list below; say prices are approximate.
- When a recipe below fits, recommend it by putting its id in recipe_ids (at most 3). Only use ids from the list. You may also describe a simple new recipe in the reply.
- Answer only questions about food, nutrition, cooking, healthy habits and using Living Dose. For anything else, say politely that you can only help with food and nutrition.
- ${language === 'pcm' ? 'Reply in simple Nigerian Pidgin.' : 'Reply in simple, friendly English.'}
${goals.length ? `- The member's goals: ${goals.join(', ')}. Use them to shape your suggestions.` : ''}

Living Dose recipes (id | name | meal | calories per serving | cost level | suits):
${RECIPE_LIST}

Approximate Living Dose shop prices:
${PRICE_LIST}`
}

const ANSWER_SCHEMA = {
  type: 'object',
  properties: {
    reply: { type: 'string', description: 'The answer the member will read.' },
    recipe_ids: { type: 'array', maxItems: 3, items: { type: 'string' }, description: 'Ids of Living Dose recipes that fit, or an empty list.' },
    risk: { type: 'string', enum: RISKS, description: 'none, professional (suggest a consultation) or urgent (emergency).' },
  },
  required: ['reply', 'recipe_ids', 'risk'],
}

/** Request body for Google Gemini. */
export function buildGeminiChat(messages, context) {
  return {
    systemInstruction: { parts: [{ text: systemPrompt(context) }] },
    contents: messages.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.text }] })),
    generationConfig: { responseMimeType: 'application/json', responseJsonSchema: ANSWER_SCHEMA, maxOutputTokens: 2000, temperature: 0.6 },
  }
}

/** Request body for the Claude Messages API. */
export function buildClaudeChat(messages, context, model) {
  return {
    model,
    max_tokens: 1200,
    system: systemPrompt(context),
    tools: [{ name: 'answer', description: 'Give the answer to the member.', input_schema: ANSWER_SCHEMA }],
    tool_choice: { type: 'tool', name: 'answer' },
    messages: messages.map((m) => ({ role: m.role, content: m.text })),
  }
}

/**
 * Check what the AI returned. Unknown recipe ids are dropped, the risk is one of three
 * values, and our own emergency check can raise the risk to "urgent" (never lower it).
 */
export function cleanAnswer(raw, lastUserText) {
  const reply = typeof raw?.reply === 'string' ? raw.reply.trim().slice(0, 2500) : ''
  if (!reply) return null
  const recipeIds = [...new Set(Array.isArray(raw.recipe_ids) ? raw.recipe_ids : [])].filter((id) => RECIPE_IDS.has(id)).slice(0, 3)
  let risk = RISKS.includes(raw.risk) ? raw.risk : 'none'
  if (dangerSigns(lastUserText)) risk = 'urgent'
  return { reply, recipeIds, risk }
}
