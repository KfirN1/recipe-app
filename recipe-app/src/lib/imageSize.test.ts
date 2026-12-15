import { describe, expect, it } from 'vitest'
import { fitWithin } from './imageSize'

describe('fitWithin', () => {
  it('scales landscape down to 1600 on the long side', () => {
    expect(fitWithin(4032, 3024)).toEqual({ width: 1600, height: 1200 })
  })
  it('scales portrait down', () => {
    expect(fitWithin(3024, 4032)).toEqual({ width: 1200, height: 1600 })
  })
  it('never scales up', () => {
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 })
  })
  it('keeps an exact 1600 square', () => {
    expect(fitWithin(1600, 1600)).toEqual({ width: 1600, height: 1600 })
  })
  it('rounds and keeps at least 1px', () => {
    expect(fitWithin(10000, 3)).toEqual({ width: 1600, height: 1 })
    expect(fitWithin(1601, 999)).toEqual({ width: 1600, height: 998 })
  })
  it('honours a custom max', () => {
    expect(fitWithin(1000, 500, 100)).toEqual({ width: 100, height: 50 })
  })
  it('rejects bad sizes', () => {
    expect(() => fitWithin(0, 10)).toThrow()
    expect(() => fitWithin(Number.NaN, 10)).toThrow()
  })
})
