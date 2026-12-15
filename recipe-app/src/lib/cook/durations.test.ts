import { describe, expect, it } from 'vitest'
import { formatDuration, parseDurations } from './durations'

const secs = (text: string) => parseDurations(text).map((m) => m.seconds)
const one = (text: string) => {
  const found = parseDurations(text)
  expect(found, text).toHaveLength(1)
  return found[0]
}

describe('parseDurations: Hebrew', () => {
  it.each([
    ['לבשל 10 דקות', 600],
    ['לבשל דקה', 60],
    ['לערבב עוד דקה אחת', 60],
    ['שתי דקות על אש גבוהה', 120],
    ['שלוש דקות', 180],
    ['חמש עשרה דקות', 900],
    ['עשרים דקות', 1200],
    ['לאפות חצי שעה', 1800],
    ['רבע שעה במקרר', 900],
    ['שלושת רבעי שעה', 2700],
    ['להתפיח שעה', 3600],
    ['להתפיח שעה וחצי', 5400],
    ['להתפיח שעה ורבע', 4500],
    ['לבשל 1.5 שעות', 5400],
    ['לבשל 1,5 שעות', 5400],
    ['לבשל שעתיים', 7200],
    ['לבשל שעתיים וחצי', 9000],
    ['2 וחצי שעות', 9000],
    ['3 שעות', 10800],
    ['30 שניות', 30],
    ['חצי דקה', 30],
    ['דקה וחצי', 90],
    ["10 דק'", 600],
    ['10דקות', 600],
    ['דקותיים', 120],
  ])('%s → %i', (text, seconds) => {
    expect(one(text).seconds).toBe(seconds)
  })

  it('uses the upper bound of a range', () => {
    expect(one('לאפות 20-25 דקות').seconds).toBe(1500)
    expect(one('לאפות 20–25 דקות').seconds).toBe(1500)
    expect(one('לאפות 20 - 25 דקות').seconds).toBe(1500)
    expect(one('לאפות 20 עד 25 דקות').seconds).toBe(1500)
    expect(one('2 או 3 דקות').seconds).toBe(180)
    expect(one('שתיים-שלוש דקות').seconds).toBe(180)
    expect(one('1-2 שעות').seconds).toBe(7200)
  })

  it('accepts glued prefixes (about, for, and)', () => {
    expect(one('לאפות כ-40 דקות').seconds).toBe(2400)
    expect(one('לאפות כ40 דקות').seconds).toBe(2400)
    expect(one('לבשל ל-5 דקות').seconds).toBe(300)
    expect(one('לנוח כחצי שעה').seconds).toBe(1800)
    expect(one('לאפות כשעה').seconds).toBe(3600)
    expect(one('במשך כשתי דקות').seconds).toBe(120)
  })

  it('keeps the matched text and index', () => {
    const text = 'מכניסים לתנור ל-20-25 דקות עד שמזהיב'
    const m = one(text)
    expect(m.text).toBe('ל-20-25 דקות')
    expect(text.slice(m.index, m.index + m.text.length)).toBe(m.text)
  })

  it('finds several durations in order', () => {
    expect(secs('מבשלים 10 דקות, מוסיפים אורז ומבשלים עוד חצי שעה. מנוחה של 5 דקות.')).toEqual([600, 1800, 300])
  })

  it('merges hours and minutes into one timer', () => {
    expect(secs('לבשל שעה ו-20 דקות')).toEqual([4800])
    expect(secs('לבשל 2 שעות ו30 דקות')).toEqual([9000])
    expect(secs('לבשל שעתיים ועשר דקות')).toEqual([7800])
  })

  it('does not merge unrelated durations', () => {
    expect(secs('שעה בתנור, ואז 10 דקות מנוחה')).toEqual([3600, 600])
  })

  it('ignores "דקה" meaning thin', () => {
    expect(secs('לפרוס לפרוסה דקה')).toEqual([])
    expect(secs('לרדד לשכבה דקה מאוד')).toEqual([])
    expect(secs('לרדד בצורה דקה')).toEqual([])
    expect(secs('פרוסות דקות')).toEqual([])
  })

  it('ignores a time of day', () => {
    expect(secs('להוציא בשעה 18:00')).toEqual([])
  })

  it('ignores text without durations', () => {
    expect(secs('לחמם תנור ל-180 מעלות')).toEqual([])
    expect(secs('2 כוסות קמח')).toEqual([])
    expect(secs('לטגן משני הצדדים')).toEqual([])
    expect(secs('לבשל כמה דקות')).toEqual([])
    expect(secs('שניות ספורות')).toEqual([])
    expect(secs('')).toEqual([])
  })
})

describe('parseDurations: English', () => {
  it.each([
    ['bake 10 minutes', 600],
    ['Bake 10 Minutes', 600],
    ['simmer 1 hour', 3600],
    ['rest 30 sec', 30],
    ['rest 30 seconds', 30],
    ['cook 5 mins', 300],
    ['cook 5 min', 300],
    ['roast 2 hrs', 7200],
    ['bake 20-25 minutes', 1500],
    ['bake 20 to 25 minutes', 1500],
    ['simmer 1.5 hours', 5400],
    ['an hour', 3600],
    ['a minute', 60],
    ['half an hour', 1800],
    ['an hour and a half', 5400],
    ['two minutes', 120],
  ])('%s → %i', (text, seconds) => {
    expect(one(text).seconds).toBe(seconds)
  })

  it('merges "2 hours and 15 minutes"', () => {
    expect(secs('braise 2 hours and 15 minutes')).toEqual([8100])
  })

  it('does not read units inside other words', () => {
    expect(secs('use a 9 inch pan')).toEqual([])
    expect(secs('add 2 minced cloves')).toEqual([])
    expect(secs('10 hrsomething')).toEqual([])
  })
})

describe('formatDuration', () => {
  it.each([
    [600, '10:00'],
    [45, '0:45'],
    [5400, '1:30:00'],
    [3599.2, '1:00:00'],
    [0, '0:00'],
    [-5, '0:00'],
  ])('%d → %s', (s, out) => {
    expect(formatDuration(s)).toBe(out)
  })
})
