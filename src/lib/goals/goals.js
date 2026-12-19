/**
 * Health goals: a target, a date to reach it by, and progress.
 *
 * Weight is updated by the member ("Update"). Blood pressure and sugar use the
 * latest daily check-in reading (or an update). Water and activity goals are daily
 * habits, counted from the dashboard's water and activity log.
 *
 * Stored on the device and synced between devices (kind 'healthGoals').
 */
import { addDays, toIso } from '@/lib/mealPlan/storage'

export const GOAL_TYPES = ['weight', 'bp', 'sugar', 'water', 'activity', 'custom']
export const HABIT_TYPES = ['water', 'activity']

const KEY = (userId) => `ld.goals.${userId}`
const DAY = 86_400_000

export function loadGoals(userId, storage = window.localStorage) {
  try {
    const list = JSON.parse(storage.getItem(KEY(userId)))
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

export function saveGoals(userId, goals, storage = window.localStorage) {
  try {
    storage.setItem(KEY(userId), JSON.stringify(goals.slice(0, 50)))
  } catch {
    /* storage full or blocked: keep going */
  }
}

const id = () => `g${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
const num = (v) => (v === '' || v == null ? null : Number(v))

/** Make a goal from the form. Returns null if something needed is missing. */
export function newGoal(input, now = new Date()) {
  const { type, deadline, title } = input
  if (!GOAL_TYPES.includes(type)) return null
  const base = { id: id(), type, deadline: deadline || null, createdAt: now.toISOString(), entries: [], done: false }
  const today = toIso(now)

  if (type === 'custom') {
    const name = (title ?? '').trim().slice(0, 80)
    return name ? { ...base, title: name } : null
  }
  if (type === 'bp') {
    const target = { sys: num(input.targetSys), dia: num(input.targetDia) }
    if (!(target.sys >= 90 && target.sys <= 160 && target.dia >= 50 && target.dia <= 100)) return null
    const start = num(input.startSys) && num(input.startDia) ? { sys: num(input.startSys), dia: num(input.startDia) } : null
    return { ...base, target, start, entries: start ? [{ date: today, value: start }] : [] }
  }
  const target = num(input.target)
  const ranges = { weight: [25, 300], sugar: [60, 200], water: [4, 16], activity: [10, 120] }
  const [lo, hi] = ranges[type]
  if (!(target >= lo && target <= hi)) return null
  if (HABIT_TYPES.includes(type)) return { ...base, target }
  const start = num(input.start)
  if (start == null || !(start >= lo && start <= 600)) return null
  return { ...base, target, start, entries: [{ date: today, value: start }] }
}

/** Add today's reading to a goal (replaces an earlier one from today). */
export function addEntry(goal, value, now = new Date()) {
  const date = toIso(now)
  return { ...goal, entries: [...goal.entries.filter((e) => e.date !== date), { date, value }].sort((a, b) => (a.date < b.date ? -1 : 1)) }
}

/** The latest value: the newest of the goal's own updates and today's check-in readings. */
export function currentValue(goal, checkins = []) {
  const own = goal.entries.at(-1) ?? null
  let fromCheckin = null
  if (goal.type === 'bp') {
    const c = checkins.find((x) => x.bp)
    if (c) fromCheckin = { date: c.date, value: { sys: c.bp.systolic, dia: c.bp.diastolic } }
  } else if (goal.type === 'sugar') {
    const c = checkins.find((x) => x.sugar != null)
    if (c) fromCheckin = { date: c.date, value: c.sugar }
  }
  if (fromCheckin && (!own || fromCheckin.date >= own.date)) return fromCheckin
  return own
}

const clamp01 = (n) => Math.max(0, Math.min(1, n))

/** Days in the last 7 (including today) that met a daily habit goal. */
export function habitDays(goal, habits = {}, now = new Date()) {
  const field = goal.type === 'water' ? 'water' : 'minutes'
  let days = 0
  for (let i = 0; i < 7; i++) {
    const h = habits[addDays(toIso(now), -i)]
    if ((h?.[field] ?? 0) >= goal.target) days++
  }
  return days
}

/**
 * Where a goal stands.
 * @returns {{ progress: number, state: 'achieved'|'onTrack'|'behind'|'overdue'|'started', current: any, daysLeft: number|null }}
 */
export function goalStatus(goal, { checkins = [], habits = {}, now = new Date() } = {}) {
  const daysLeft = goal.deadline ? Math.ceil((new Date(`${goal.deadline}T23:59:59`).getTime() - now.getTime()) / DAY) : null
  const late = daysLeft != null && daysLeft < 0

  if (goal.type === 'custom') {
    return { progress: goal.done ? 1 : 0, state: goal.done ? 'achieved' : late ? 'overdue' : 'started', current: null, daysLeft }
  }

  if (HABIT_TYPES.includes(goal.type)) {
    const days = habitDays(goal, habits, now)
    const field = goal.type === 'water' ? 'water' : 'minutes'
    const today = habits[toIso(now)]?.[field] ?? 0
    return { progress: days / 7, state: days >= 5 ? 'onTrack' : 'started', current: today, days, daysLeft }
  }

  const cur = currentValue(goal, checkins)
  const val = (v) => (goal.type === 'bp' ? v?.sys : v)
  const start = val(goal.start)
  const target = val(goal.target)
  const now_ = val(cur?.value)

  let achieved
  if (goal.type === 'bp') achieved = cur ? cur.value.sys <= goal.target.sys && cur.value.dia <= goal.target.dia : false
  else if (goal.type === 'sugar') achieved = now_ != null && now_ <= target
  else achieved = now_ != null && (start >= target ? now_ <= target : now_ >= target)

  let progress = 0
  if (achieved) progress = 1
  else if (start != null && now_ != null && start !== target) progress = clamp01((start - now_) / (start - target))

  if (achieved) return { progress: 1, state: 'achieved', current: cur, daysLeft }
  if (late) return { progress, state: 'overdue', current: cur, daysLeft }

  // Compare with how far along the time is
  let state = 'started'
  if (goal.deadline && start != null) {
    const total = new Date(`${goal.deadline}T23:59:59`).getTime() - new Date(goal.createdAt).getTime()
    const elapsed = clamp01((now.getTime() - new Date(goal.createdAt).getTime()) / Math.max(total, DAY))
    if (elapsed >= 0.15) state = progress >= elapsed - 0.15 ? 'onTrack' : 'behind'
  }
  return { progress, state, current: cur, daysLeft }
}

/** A goal that tracks something the member types in and hasn't been updated for a week. */
export function needsUpdate(goal, { checkins = [], now = new Date() } = {}) {
  if (goal.done || !['weight', 'bp', 'sugar'].includes(goal.type)) return false
  const cur = currentValue(goal, checkins)
  const last = cur?.date ?? goal.createdAt.slice(0, 10)
  return now.getTime() - new Date(`${last}T12:00:00`).getTime() >= 7 * DAY
}

/** Deadline shortcuts in the form. */
export function deadlineIn(months, now = new Date()) {
  const d = new Date(now)
  d.setMonth(d.getMonth() + months)
  return toIso(d)
}
