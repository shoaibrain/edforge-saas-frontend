// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { allowedKeys, shapeProblems } from './design-draws.mjs'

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
})
