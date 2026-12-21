/**
 * "Your next step": the one thing the dashboard asks the member to do now.
 *
 * New members get one step at a time instead of a long setup list, so the
 * app never feels like homework. Safety comes first, then anything booked,
 * then the health check, then today's habits.
 */

/** Glasses of water someone would usually have had by this hour (8 a day, 7am to 9pm). */
export function expectedWater(hour) {
  if (hour < 9) return 0
  return Math.min(8, Math.floor((hour - 7) / 1.75))
}

/** Meals someone would usually have eaten by this hour. */
export function expectedMeals(hour) {
  if (hour < 11) return 0
  if (hour < 16) return 1
  if (hour < 21) return 2
  return 3
}

const MINUTE = 60_000

/**
 * @param {object} s
 * @param {boolean} s.hasRecord        a finished health check exists
 * @param {string}  s.fullCheck        'never' | 'ok' | 'soon' | 'due' (from fullCheckStatus)
 * @param {object|null} s.checkin      today's check-in, or null
 * @param {boolean} s.urgent           today's check-in has a warning sign
 * @param {object|null} s.nextAppt     next booked consultation { id, start }
 * @param {boolean} s.planSeen         has opened the meal plan at least once
 * @param {number}  s.water            glasses today
 * @param {number}  s.mealsDone        meals ticked today
 * @param {boolean} s.goalNeedsUpdate  a weight, BP or sugar goal hasn't been updated for a week
 * @param {object|null} s.newPlan      a care plan the member hasn't opened yet { id }
 * @param {object|null} s.followUpDue  a follow-up that's due and not booked { professionalId }
 * @param {Date}    s.now
 * @returns {{ id: string, to: string, tone: string, minutes?: number }}
 */
export function nextStep(s) {
  const now = s.now ?? new Date()
  const hour = now.getHours()

  if (s.urgent) return { id: 'urgent', to: '/care?s=doctor', tone: 'berry' }

  if (s.nextAppt) {
    const startsIn = new Date(s.nextAppt.start).getTime() - now.getTime()
    if (startsIn < 30 * MINUTE) return { id: 'joinAppt', to: `/care/appointments/${s.nextAppt.id}`, tone: 'sky' }
  }

  if (s.newPlan) return { id: 'newPlan', to: `/care/appointments/${s.newPlan.id}#plan`, tone: 'leaf', minutes: 2 }
  if (!s.hasRecord) return { id: 'healthCheck', to: '/health-check', tone: 'ember', minutes: 5 }
  if (!s.checkin) return { id: 'checkin', to: '/check-in', tone: 'leaf', minutes: 1 }
  if (s.followUpDue) return { id: 'followUp', to: `/care/${s.followUpDue.professionalId}`, tone: 'sky', minutes: 2 }
  if (s.fullCheck === 'due') return { id: 'retake', to: '/health-check', tone: 'ember', minutes: 5 }
  if (!s.planSeen) return { id: 'plan', to: '/plan', tone: 'ember', minutes: 2 }
  if (s.water < 8 && s.water < expectedWater(hour)) return { id: 'water', to: '/challenges/water', tone: 'sky', minutes: 1 }
  if (s.mealsDone < expectedMeals(hour)) return { id: 'logMeal', to: '/plan', tone: 'ember', minutes: 1 }
  if (s.goalNeedsUpdate) return { id: 'goalUpdate', to: '/health/goals', tone: 'ember', minutes: 1 }
  return { id: 'allDone', to: '/learn', tone: 'leaf' }
}
