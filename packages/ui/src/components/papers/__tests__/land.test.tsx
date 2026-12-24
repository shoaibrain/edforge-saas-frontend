import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { act, render } from '@testing-library/react'
import { initI18n } from '@edforge/i18n'
import { Preview, type Face } from '..'

const ready: Face = { is: 'ready', pages: [{ small: '/files/p.webp' }] }
const size = { h: 120 }

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

function fakeAnimate() {
  const runs: { el: Element; keyframes: Keyframe[]; options: KeyframeAnimationOptions; finish(): void }[] = []
  const animate = vi.fn(function (this: Element, keyframes: Keyframe[], options: KeyframeAnimationOptions) {
    const a = { onfinish: null as null | (() => void), cancel: vi.fn() }
    runs.push({ el: this, keyframes, options, finish: () => a.onfinish?.() })
    return a as unknown as Animation
  })
  Object.defineProperty(Element.prototype, 'animate', { value: animate, configurable: true, writable: true })
  return runs
}

function reduce(on: boolean) {
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: on && q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {} }))
}

afterEach(() => {
  delete (Element.prototype as { animate?: unknown }).animate
  vi.unstubAllGlobals()
})

describe('a paper lands on a stack', () => {
  it('slides one in behind the top paper, once, in 360 ms, and squares up only after it lands', () => {
    reduce(false)
    const runs = fakeAnimate()
    const { container, rerender } = render(<Preview kind="issued" face={ready} size={size} count={17} loose landed={15} />)
    expect(container.querySelectorAll('.ed-back')).toHaveLength(2)
    rerender(<Preview kind="issued" face={ready} size={size} count={17} loose={false} landed={16} />)
    expect(container.querySelectorAll('.ed-back')).toHaveLength(3)
    expect(runs).toHaveLength(1)
    expect(runs[0].options).toEqual({ duration: 360, easing: 'cubic-bezier(.2,.8,.2,1)' })
    expect(runs[0].keyframes[0]).toEqual({ opacity: 0, transform: 'translate(26px,-34px) rotate(5deg)' })
    expect(runs[0].keyframes[2]).toEqual({ opacity: 1, transform: 'translate(7px,-7px) rotate(1deg)' })
    expect(runs[0].el).toBe(container.querySelector('.ed-pile > .ed-back'))
    expect(container.querySelector('.ed-pile')?.classList.contains('loose')).toBe(true)
    act(() => runs[0].finish())
    expect(container.querySelectorAll('.ed-back')).toHaveLength(2)
    expect(container.querySelector('.ed-pile')?.classList.contains('loose')).toBe(false)
  })

  it('stays loose while the set is still coming in', () => {
    reduce(false)
    const runs = fakeAnimate()
    const { container, rerender } = render(<Preview kind="issued" face={ready} size={size} count={17} loose landed={3} />)
    rerender(<Preview kind="issued" face={ready} size={size} count={17} loose landed={4} />)
    act(() => runs[0].finish())
    expect(container.querySelector('.ed-pile')?.classList.contains('loose')).toBe(true)
  })

  it('does not move on first show, on hover or on any other change', () => {
    reduce(false)
    const runs = fakeAnimate()
    const { rerender } = render(<Preview kind="issued" face={ready} size={size} count={17} loose landed={4} />)
    rerender(<Preview kind="issued" face={ready} size={{ h: 140 }} count={17} loose landed={4} />)
    expect(runs).toHaveLength(0)
  })

  it('skips the motion when less motion is asked for, and squares up at once', () => {
    reduce(true)
    const runs = fakeAnimate()
    const { container, rerender } = render(<Preview kind="issued" face={ready} size={size} count={17} loose landed={16} />)
    rerender(<Preview kind="issued" face={ready} size={size} count={17} loose={false} landed={17} />)
    expect(runs).toHaveLength(0)
    expect(container.querySelectorAll('.ed-back')).toHaveLength(2)
    expect(container.querySelector('.ed-pile')?.classList.contains('loose')).toBe(false)
  })
})
