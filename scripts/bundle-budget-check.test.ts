import { describe, expect, it } from 'vitest'
// @ts-expect-error plain ESM script without types
import { measure, namedOf, overBudget } from './bundle-budget-check.mjs'

const named = { sheetjs: { maxGzipKB: 160 } }
const budget = { totalGzipKB: 1000, largestGzipKB: 250, over150: 1, named }
const chunks = [
  { file: 'static/js/async/9729.abc.js', gzipKB: 246 },
  { file: 'static/js/async/sheetjs.def.js', gzipKB: 156 },
  { file: 'static/js/async/1292.ghi.js', gzipKB: 200 },
  { file: 'static/js/app.js', gzipKB: 40 },
]

describe('bundle budget with named chunks', () => {
  it('matches a named chunk by its file name only', () => {
    expect(namedOf('static/js/async/sheetjs.def.js', named)).toBe('sheetjs')
    expect(namedOf('static/js/async/not-sheetjs.def.js', named)).toBeNull()
  })

  it('leaves a named chunk out of the over-150 count and the largest chunk, but not the total', () => {
    const m = measure([chunks[1], chunks[3]], named)
    expect(m.over150).toBe(0)
    expect(m.largestGzipKB).toBe(40)
    expect(m.totalGzipKB).toBe(196)
  })

  it('still counts every other chunk over 150 KB', () => {
    const m = measure(chunks, named)
    expect(m.over150).toBe(2)
    expect(overBudget(m, budget)).toEqual(['2 chunks over 150 KB > 1'])
  })

  it('fails a named chunk over its own cap', () => {
    const m = measure([{ file: 'static/js/async/sheetjs.x.js', gzipKB: 161 }], named)
    expect(overBudget(m, { ...budget, over150: 0 })).toEqual(['named chunk "sheetjs" 161 KB > 160 KB'])
  })

  it('fails when the named chunk is gone or split', () => {
    expect(overBudget(measure([chunks[3]], named), budget)[0]).toMatch(/0 files named sheetjs/)
    const two = measure([{ file: 'a/sheetjs.1.js', gzipKB: 10 }, { file: 'a/sheetjs.2.js', gzipKB: 10 }], named)
    expect(overBudget(two, budget)[0]).toMatch(/2 files named sheetjs/)
  })

  it('does not fail on the total, which only counts how much app there is', () => {
    const many = Array.from({ length: 20 }, (_, i) => ({ file: `static/js/async/${i}.js`, gzipKB: 100 }))
    const m = measure([...many, chunks[1]], named)
    expect(m.totalGzipKB).toBeGreaterThan(budget.totalGzipKB)
    expect(overBudget(m, budget)).toEqual([])
  })

  it('passes a build within every limit', () => {
    expect(overBudget(measure([chunks[0], chunks[1], chunks[3]], named), budget)).toEqual([])
  })
})
