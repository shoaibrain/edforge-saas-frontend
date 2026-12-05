import { afterEach, describe, expect, it, vi } from 'vitest'
import { scrollToField } from '../scroll-to-field'

const withMotion = (reduce: boolean) =>
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: reduce && q.includes('reduce'), media: q }))

describe('scrollToField', () => {
  afterEach(() => vi.unstubAllGlobals())

  it.each([
    [false, 'smooth'],
    [true, 'auto'],
  ])('reduced motion %s scrolls with %s', (reduce, behavior) => {
    withMotion(reduce)
    const el = { scrollIntoView: vi.fn() } as unknown as HTMLElement
    scrollToField(el)
    expect(el.scrollIntoView).toHaveBeenCalledWith({ block: 'center', behavior })
  })

  it('does nothing without a field', () => {
    withMotion(false)
    expect(() => scrollToField(null)).not.toThrow()
  })
})
