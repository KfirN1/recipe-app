import { describe, expect, it } from 'vitest'
import { addMinute, dueTimers, markFired, remainingSec, sortTimers, startTimer } from './timers'

const T0 = 1_700_000_000_000

describe('timers', () => {
  it('counts down from Date.now-based end time', () => {
    const t = startTimer('10 דקות', 1, 600, T0, 'a')
    expect(remainingSec(t, T0)).toBe(600)
    expect(remainingSec(t, T0 + 590_500)).toBe(9.5)
    expect(remainingSec(t, T0 + 700_000)).toBe(0)
  })

  it('stays accurate after a long gap (backgrounded tab)', () => {
    const t = startTimer('שעה', 1, 3600, T0, 'a')
    expect(remainingSec(t, T0 + 30 * 60_000)).toBe(1800)
  })

  it('fires each timer once', () => {
    const timers = [startTimer('a', 1, 10, T0, 'a'), startTimer('b', 2, 100, T0, 'b')]
    expect(dueTimers(timers, T0 + 5000)).toHaveLength(0)
    expect(markFired(timers, T0 + 5000)).toBe(timers)
    const fired = markFired(timers, T0 + 10_000)
    expect(fired[0].firedAt).toBe(T0 + 10_000)
    expect(fired[1].firedAt).toBeNull()
    expect(dueTimers(fired, T0 + 20_000)).toHaveLength(0)
  })

  it('sorts by time left', () => {
    const timers = [startTimer('a', 1, 100, T0, 'a'), startTimer('b', 2, 10, T0, 'b')]
    expect(sortTimers(timers).map((t) => t.id)).toEqual(['b', 'a'])
  })

  it('adds a minute, restarting a finished timer', () => {
    const t = startTimer('a', 1, 10, T0, 'a')
    expect(addMinute(t, T0).endsAt).toBe(T0 + 70_000)
    const [done] = markFired([t], T0 + 20_000)
    const again = addMinute(done, T0 + 30_000)
    expect(again.firedAt).toBeNull()
    expect(again.endsAt).toBe(T0 + 90_000)
  })
})
