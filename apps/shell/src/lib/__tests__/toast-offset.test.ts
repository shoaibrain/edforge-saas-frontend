import { afterEach, describe, expect, it } from 'vitest'
import { chromeTops, toastBottom, TOAST_GAP } from '../toast-offset'

function box(top: number, height: number): DOMRect {
  return { top, height, bottom: top + height, left: 0, right: 390, width: 390, x: 0, y: top, toJSON: () => ({}) } as DOMRect
}

function withBox<T extends HTMLElement>(el: T, top: number, height: number, hasBox = true): T {
  el.getBoundingClientRect = () => box(top, height)
  el.getClientRects = () => (hasBox ? [box(top, height)] : []) as unknown as DOMRectList
  return el
}

afterEach(() => {
  document.body.innerHTML = ''
})

describe('toastBottom (SH-6)', () => {
  it('keeps toasts a gap above the highest chrome', () => {
    // An 844px screen; the dock's capsule starts at 758 (58 high, lifted 28).
    expect(toastBottom(844, [758])).toBe(844 - 758 + TOAST_GAP)
    // A Save bar taller than the dock wins.
    expect(toastBottom(844, [758, 700])).toBe(844 - 700 + TOAST_GAP)
  })

  it('is null with no chrome on screen', () => {
    expect(toastBottom(844, [])).toBeNull()
    expect(toastBottom(844, [900, Number.NaN])).toBeNull()
  })
})

describe('chromeTops', () => {
  it('reads the dock and a bottom bar, and a display: contents marker through its children', () => {
    const dock = withBox(document.createElement('div'), 758, 86)
    dock.setAttribute('data-dock', 'pushed')
    document.body.append(dock)
    const marker = withBox(document.createElement('div'), 0, 0, false)
    marker.setAttribute('data-bottom-bar', '')
    marker.append(withBox(document.createElement('div'), 712, 132))
    document.body.append(marker)
    expect(chromeTops().sort()).toEqual([712, 758])
  })

  it('skips chrome with no height', () => {
    const dock = withBox(document.createElement('div'), 844, 0)
    dock.setAttribute('data-dock', 'root')
    document.body.append(dock)
    expect(chromeTops()).toEqual([])
  })
})
