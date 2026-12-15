// Kitchen timers based on wall-clock end times, so a backgrounded tab stays accurate.
// Pure: tested in timers.test.ts.

export interface CookTimer {
  id: string
  /** what the user tapped, e.g. "20-25 דקות" */
  label: string
  /** step number (1-based) the timer came from */
  step: number
  durationSec: number
  /** Date.now() value when the timer ends */
  endsAt: number
  /** set once the alarm has fired */
  firedAt: number | null
}

export function startTimer(label: string, step: number, durationSec: number, now: number, id: string): CookTimer {
  return { id, label, step, durationSec, endsAt: now + durationSec * 1000, firedAt: null }
}

export const remainingSec = (t: CookTimer, now: number) => Math.max(0, (t.endsAt - now) / 1000)

/** Timers that just reached zero and have not rung yet. */
export const dueTimers = (timers: CookTimer[], now: number) => timers.filter((t) => t.firedAt === null && t.endsAt <= now)

/** Mark due timers as fired; returns the same array when nothing changed. */
export function markFired(timers: CookTimer[], now: number): CookTimer[] {
  if (dueTimers(timers, now).length === 0) return timers
  return timers.map((t) => (t.firedAt === null && t.endsAt <= now ? { ...t, firedAt: now } : t))
}

/** Running timers first by time left, finished ones after. */
export const sortTimers = (timers: CookTimer[]) => [...timers].sort((a, b) => a.endsAt - b.endsAt)

export const addMinute = (t: CookTimer, now: number): CookTimer =>
  t.firedAt === null ? { ...t, endsAt: t.endsAt + 60_000 } : { ...t, endsAt: now + 60_000, firedAt: null }
