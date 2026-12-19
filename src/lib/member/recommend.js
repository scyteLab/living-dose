/**
 * "Your starting point" / "Recommended for you": an assessment, an expert and
 * something to read, chosen from the goals picked at sign-up and, once it
 * exists, the health check's priorities.
 */
import { ARTICLE_FOR_PRIORITY, ARTICLES_BY_SLUG } from '@/data/articles'

/** Sign-up goals, in the order they're shown. */
export const GOALS = ['eat', 'weight', 'gain', 'sugar', 'heart', 'pregnancy', 'kids', 'fitness', 'mind', 'prevent', 'energy']

const ARTICLE_FOR_GOAL = {
  sugar: 'blood-sugar-nigerian-food',
  heart: 'fewer-seasoning-cubes',
  weight: 'gentle-weight-loss',
  pregnancy: 'eating-well-in-pregnancy',
  fitness: '150-active-minutes',
  energy: '150-active-minutes',
  mind: 'talking-about-feelings',
  kids: 'more-vegetables',
  eat: 'more-vegetables',
  gain: 'more-vegetables',
  prevent: 'healthy-habits-long-run',
}

const EXPERT_FOR_GOAL = {
  mind: 'psychologist',
  fitness: 'coach',
  energy: 'coach',
  prevent: 'doctor',
}

/** The goal that decides the suggestions: health conditions first, then the rest in list order. */
export function leadGoal(goals = []) {
  const order = ['sugar', 'heart', 'pregnancy', 'mind', 'weight', 'gain', 'kids', 'fitness', 'prevent', 'energy', 'eat']
  return order.find((g) => goals.includes(g)) ?? null
}

/**
 * @returns {{ assessment: 'healthCheck'|'checkin', expert: string, article: object, goal: string|null }}
 */
export function recommendations(goals = [], record = null) {
  const goal = leadGoal(goals)
  const priority = record?.results?.priorities?.find((p) => ARTICLE_FOR_PRIORITY[p.id])
  const slug = (priority && ARTICLE_FOR_PRIORITY[priority.id]) ?? ARTICLE_FOR_GOAL[goal] ?? 'healthy-habits-long-run'
  return {
    goal,
    assessment: record ? 'checkin' : 'healthCheck',
    expert: EXPERT_FOR_GOAL[goal] ?? 'dietitian',
    article: ARTICLES_BY_SLUG[slug] ?? ARTICLES_BY_SLUG['healthy-habits-long-run'],
  }
}
