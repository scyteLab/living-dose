/**
 * Care plans: what a professional writes after a consultation, for the member to follow.
 *
 * A care plan is the consultation summary (what we discussed, next steps and a follow-up)
 * plus optional sections: meal focus, nutrition and activity advice, medicines, tests to
 * do, what to check at home, suggested health goals and when to get help urgently.
 *
 * The member ticks steps off and adds suggested goals; that progress is kept on their
 * device and synced (kind 'carePlanProgress').
 */
import { newGoal } from '@/lib/goals/goals'

export const MEAL_FOCUS = ['lowSalt', 'lowSugar', 'highFibre', 'highProtein', 'smallerPortions', 'moreVeg']
export const MONITOR = ['bp', 'sugar', 'weight', 'water']
export const GOAL_SUGGESTIONS = ['weight', 'bp', 'sugar', 'water', 'activity']
export const FOLLOW_UP_DAYS = { '2weeks': 14, '4weeks': 28, '3months': 91 }

const LIMITS = { nutrition: 800, activity: 500, medicines: 800, warning: 500 }
const DAY = 86_400_000
const text = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const num = (v) => (v === '' || v == null ? null : Number(v))

/** Keep only what a care plan may hold, trimmed and limited. */
export function cleanPlan(input = {}) {
  const plan = {}
  for (const [k, max] of Object.entries(LIMITS)) {
    const v = text(input[k], max)
    if (v) plan[k] = v
  }
  const focus = (input.mealFocus ?? []).filter((f) => MEAL_FOCUS.includes(f))
  if (focus.length) plan.mealFocus = [...new Set(focus)]
  const monitor = (input.monitor ?? []).filter((m) => MONITOR.includes(m))
  if (monitor.length) plan.monitor = [...new Set(monitor)]
  const tests = (input.tests ?? [])
    .map((s) => text(s, 120))
    .filter(Boolean)
    .slice(0, 6)
  if (tests.length) plan.tests = tests

  const goals = []
  for (const g of input.goals ?? []) {
    if (!GOAL_SUGGESTIONS.includes(g?.type) || goals.some((x) => x.type === g.type)) continue
    if (g.type === 'bp') {
      const sys = num(g.targetSys)
      const dia = num(g.targetDia)
      if (sys >= 90 && sys <= 160 && dia >= 50 && dia <= 100) goals.push({ type: 'bp', targetSys: sys, targetDia: dia })
    } else {
      const target = num(g.target)
      const ranges = { weight: [25, 300], sugar: [60, 200], water: [4, 16], activity: [10, 120] }
      const [lo, hi] = ranges[g.type]
      if (target >= lo && target <= hi) goals.push({ type: g.type, target })
    }
  }
  if (goals.length) plan.goals = goals.slice(0, 4)
  return plan
}

export const hasPlanSections = (plan) => Boolean(plan && Object.keys(plan).length)

/** When the follow-up is due, as a Date (or null). */
export function followUpDate(summary) {
  const days = FOLLOW_UP_DAYS[summary?.followUp]
  if (!days || !summary.writtenAt) return null
  return new Date(new Date(summary.writtenAt).getTime() + days * DAY)
}

/**
 * Where the follow-up stands for one consultation.
 * 'booked' once a later consultation with the same professional exists.
 * 'due' from 3 days before the date; 'later' before that.
 */
export function followUpState(appt, appointments = [], now = new Date()) {
  const due = followUpDate(appt.summary)
  if (!due) return { state: 'none', due: null }
  const rebooked = appointments.some(
    (a) => a.id !== appt.id && a.professionalId === appt.professionalId && a.status !== 'cancelled' && new Date(a.start) > new Date(appt.start),
  )
  if (rebooked) return { state: 'booked', due }
  return { state: due.getTime() - now.getTime() <= 3 * DAY ? 'due' : 'later', due }
}

/** The member's to-do list from a plan: next steps and tests, each with a stable id. */
export function planTasks(summary) {
  const steps = (summary?.nextSteps ?? []).map((s, i) => ({ id: `step-${i}`, kind: 'step', text: s }))
  const tests = (summary?.plan?.tests ?? []).map((s, i) => ({ id: `test-${i}`, kind: 'test', text: s }))
  return [...steps, ...tests]
}

/** Consultations that have a plan, newest first. */
export function plansFrom(appointments = []) {
  return appointments.filter((a) => a.summary).sort((a, b) => (a.summary.writtenAt < b.summary.writtenAt ? 1 : -1))
}

// ---------- The member's progress, on this device and synced ----------
const KEY = (userId) => `ld.careplan.${userId}`

export function loadProgress(userId, storage = window.localStorage) {
  try {
    const v = JSON.parse(storage.getItem(KEY(userId)))
    return v && typeof v === 'object' ? v : {}
  } catch {
    return {}
  }
}

export function saveProgress(userId, progress, storage = window.localStorage) {
  try {
    storage.setItem(KEY(userId), JSON.stringify(progress))
  } catch {
    /* full or blocked */
  }
}

/** Progress for one plan: { done: { taskId: true }, goals: { type: true }, seen: iso } */
export const planProgress = (progress, apptId) => progress[apptId] ?? { done: {}, goals: {}, seen: null }

/** A plan written (or updated) since the member last opened it. */
export const isNewPlan = (appt, progress) => {
  const seen = planProgress(progress, appt.id).seen
  return !seen || seen < appt.summary.writtenAt
}

/** Turn a suggested goal into the health-goal form's input, with a deadline at the follow-up. */
export function goalFromSuggestion(s, summary, start = {}) {
  const due = followUpDate(summary)
  const deadline = due && ['weight', 'bp', 'sugar'].includes(s.type) ? due.toISOString().slice(0, 10) : null
  if (s.type === 'bp') return newGoal({ type: 'bp', targetSys: s.targetSys, targetDia: s.targetDia, startSys: start.sys, startDia: start.dia, deadline })
  if (s.type === 'weight' || s.type === 'sugar') return start.value != null ? newGoal({ type: s.type, target: s.target, start: start.value, deadline }) : null
  return newGoal({ type: s.type, target: s.target })
}
