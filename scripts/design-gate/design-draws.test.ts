// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { allowedKeys, DESIGN_RULES, closureProblems, shapeProblems, tripProblems, vagueElement } from './design-draws.mjs'

const map = { devices: { phone: [390, 844] }, screens: { 'bill--issued': { design: 'screens/b.html', persona: 'admin', devices: ['phone'] } } }
const entry = { rule: 'style/decorative-gradient', file: 'packages/ui/a.tsx', capture: 'bill--issued', device: 'phone', element: '.fade', reason: 'the fade the frame draws' }

describe('design draws list', () => {
  it('accepts a complete entry and allows its rule in its file only', () => {
    expect(shapeProblems([entry], map)).toEqual([])
    expect([...allowedKeys([entry])]).toEqual(['style/decorative-gradient@packages/ui/a.tsx'])
  })
  it('refuses a rule the gate cannot check on the design', () => {
    expect(shapeProblems([{ ...entry, rule: 'style/boxed-card' }], map).join()).toMatch(/no design check/)
  })
  it('refuses a capture that is not locked, a device it is not drawn for, and missing fields', () => {
    expect(shapeProblems([{ ...entry, capture: 'made-up' }], map).join()).toMatch(/not a locked capture/)
    expect(shapeProblems([{ ...entry, device: 'desktop' }], map).join()).toMatch(/not drawn for desktop/)
    expect(shapeProblems([{ ...entry, reason: '' }], map).join()).toMatch(/reason is missing/)
    expect(shapeProblems([{ ...entry, file: '../x.tsx' }], map).join()).toMatch(/inside the app/)
  })
  it('refuses a loose element: *, a bare tag, a selector list', () => {
    expect(shapeProblems([{ ...entry, element: '*' }], map).join()).toMatch(/uses \*/)
    expect(shapeProblems([{ ...entry, element: 'main > div' }], map).join()).toMatch(/bare tag/)
    expect(shapeProblems([{ ...entry, element: '.fade, .other' }], map).join()).toMatch(/selector list/)
    expect(vagueElement('.bs-prev .bs-mini')).toBeNull()
  })
  it('refuses a count that is not a whole number of 1 or more', () => {
    expect(shapeProblems([{ ...entry, count: 0 }], map).join()).toMatch(/count must be/)
    expect(shapeProblems([{ ...entry, count: 2 }], map)).toEqual([])
  })
  it('holds the file to the entries\' count: more hits fail, none means the entry goes', () => {
    expect(tripProblems([entry], () => 1)).toEqual([])
    expect(tripProblems([entry], () => 2).join()).toMatch(/trips style\/decorative-gradient 2 times; the list covers 1/)
    expect(tripProblems([entry, { ...entry, element: '.fade2' }], () => 2)).toEqual([])
    expect(tripProblems([{ ...entry, count: 3 }], () => 3)).toEqual([])
    expect(tripProblems([entry], () => 0).join()).toMatch(/no longer needed/)
  })

  it('lists a looping live dot, never a still one or a looping loading block', () => {
    const dot = (size: number, text = '') => ({ children: [], textContent: text, getBoundingClientRect: () => ({ width: size, height: size }) }) as unknown as Element
    const drawn = (loop: string, el: Element) => {
      vi.stubGlobal('getComputedStyle', () => ({ animationIterationCount: loop }))
      return DESIGN_RULES['style/looping-skeleton'](el)
    }
    expect(drawn('infinite', dot(8))).toBe(true)
    expect(drawn('1', dot(8))).toBe(false)
    expect(drawn('infinite', dot(40))).toBe(false)
    expect(drawn('infinite', dot(8, 'Loading'))).toBe(false)
    vi.unstubAllGlobals()
  })

  it('a golden capture vouches only for files its own golden page draws', { timeout: 30_000 }, async () => {
    const map = {
      screens: {
        'x-y@golden-table': { route: '/dev/golden/table' },
        'x-y@golden-time': { route: '/dev/golden/time' },
      },
    }
    const entry = (capture: string) => ({ rule: 'style/decorative-gradient', file: 'apps/shell/src/pages/_golden/table/index.tsx', capture, device: 'phone', element: '.x', reason: 'r' })
    expect(await closureProblems([entry('x-y@golden-table')], map, '.')).toEqual([])
    expect(await closureProblems([entry('x-y@golden-time')], map, '.')).toEqual([
      'style/decorative-gradient in apps/shell/src/pages/_golden/table/index.tsx (x-y@golden-time): /dev/golden/time never draws this file, so its frame can\'t vouch for it',
    ])
  })
})
