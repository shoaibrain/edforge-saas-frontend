/**
 * The shell's one scroll owner (FS-5): one passive listener on #main-content
 * however many parts read it, one frame per burst of scroll events, the dock's
 * condense rule, and the scroll edge written to the bar only.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import { useRef } from 'react'
import {
  DOCK_RESTORE_MS,
  DOCK_SCROLL_STEP,
  DOCK_TOP_ZONE,
  PROBE_MS,
  nextDockCondensed,
  shellScroll,
  useShellScroll,
  useShellScrollOwner,
  useShellScrollPart,
} from '../useShellScroll'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

function Bar() {
  const ref = useRef<HTMLDivElement>(null)
  useShellScrollPart('bar', ref)
  const titled = useShellScroll((s) => s.titled)
  return <div ref={ref} data-testid="bar" data-titled={titled} />
}

function Dock() {
  const ref = useRef<HTMLDivElement>(null)
  useShellScrollPart('dock', ref)
  const condensed = useShellScroll((s) => s.condensed)
  return <div ref={ref} data-testid="dock" data-condensed={condensed} />
}

function Shell({ screen: name = '/home' }: { screen?: string }) {
  useShellScrollOwner(name)
  return null
}

function scroll(top: number) {
  const pane = document.getElementById('main-content')!
  pane.scrollTop = top
  act(() => {
    pane.dispatchEvent(new Event('scroll'))
    shellScroll.flush()
  })
}

describe('useShellScroll', () => {
  it('is the only scroll listener on #main-content, however many parts read it, and it is passive', () => {
    const added: [string, unknown][] = []
    const real = HTMLElement.prototype.addEventListener
    vi.spyOn(HTMLElement.prototype, 'addEventListener').mockImplementation(function (this: HTMLElement, type: string, fn: EventListenerOrEventListenerObject, opts?: boolean | AddEventListenerOptions) {
      if (this.id === 'main-content') added.push([type, opts])
      return real.call(this, type, fn, opts)
    })
    render(
      <main id="main-content">
        <Shell />
        <Bar />
        <Dock />
        <Bar />
      </main>,
    )
    expect(added.filter(([type]) => type === 'scroll')).toEqual([['scroll', { passive: true }]])
  })

  it('runs one frame for a burst of scroll events', () => {
    const frames = vi.spyOn(window, 'requestAnimationFrame')
    render(
      <main id="main-content">
        <Bar />
      </main>,
    )
    act(() => shellScroll.flush())
    frames.mockClear()
    const pane = document.getElementById('main-content')!
    act(() => {
      for (let i = 1; i <= 5; i++) {
        pane.scrollTop = i * 10
        pane.dispatchEvent(new Event('scroll'))
      }
    })
    expect(frames).toHaveBeenCalledTimes(1)
  })

  it('writes the scroll edge on the bar only, 0 at rest and full at 28', () => {
    render(
      <main id="main-content">
        <Bar />
      </main>,
    )
    const bar = screen.getByTestId('bar')
    act(() => shellScroll.flush())
    expect(bar.style.getPropertyValue('--edge')).toBe('0.000')
    scroll(7)
    expect(bar.style.getPropertyValue('--edge')).toBe('0.250')
    scroll(300)
    expect(bar.style.getPropertyValue('--edge')).toBe('1.000')
    expect(document.getElementById('main-content')!.style.getPropertyValue('--edge')).toBe('')
  })

  it('condenses the dock going down, opens it going up, near the top and after a second still; a new screen starts full', () => {
    vi.useFakeTimers()
    const { rerender } = render(
      <main id="main-content">
        <Shell screen="/home" />
        <Dock />
      </main>,
    )
    const dock = screen.getByTestId('dock')
    scroll(200)
    expect(dock).toHaveAttribute('data-condensed', 'true')
    scroll(150)
    expect(dock).toHaveAttribute('data-condensed', 'false')
    scroll(300)
    expect(dock).toHaveAttribute('data-condensed', 'true')
    act(() => {
      vi.advanceTimersByTime(DOCK_RESTORE_MS)
    })
    expect(dock).toHaveAttribute('data-condensed', 'false')
    scroll(400)
    expect(dock).toHaveAttribute('data-condensed', 'true')
    scroll(10)
    expect(dock).toHaveAttribute('data-condensed', 'false')
    scroll(500)
    expect(dock).toHaveAttribute('data-condensed', 'true')
    rerender(
      <main id="main-content">
        <Shell screen="/people" />
        <Dock />
      </main>,
    )
    expect(dock).toHaveAttribute('data-condensed', 'false')
  })

  it('tells the bar when the title is under it', () => {
    render(
      <main id="main-content">
        <Bar />
        <h1>Students</h1>
      </main>,
    )
    const bar = screen.getByTestId('bar')
    // jsdom lays nothing out: with no measurable title the bar takes it past 30.
    scroll(30)
    expect(bar).toHaveAttribute('data-titled', 'false')
    scroll(31)
    expect(bar).toHaveAttribute('data-titled', 'true')
  })

  it('joins a toolbar to the bar on a wide pane, where the column sits past a wide margin', () => {
    const rect = (left: number, top: number, width: number, height: number) =>
      ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) }) as DOMRect
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      if (this.id === 'main-content') return rect(240, 0, 1680, 1000)
      if (this.dataset.testid === 'bar') return rect(240, 0, 1680, 56)
      return rect(480, 56, 1200, 60)
    })
    // The column runs from 480 to 1680.
    Object.defineProperty(document, 'elementFromPoint', {
      value: (x: number) => (x >= 480 && x <= 1680 ? document.getElementById('toolbar') : document.getElementById('main-content')),
      configurable: true,
    })
    render(
      <main id="main-content">
        <Bar />
        <div id="toolbar" style={{ position: 'sticky', top: '56px' }} />
      </main>,
    )
    scroll(300)
    expect(document.getElementById('toolbar')).toHaveAttribute('data-ef-band')
    delete (document as unknown as Record<string, unknown>).elementFromPoint
  })

  it('hit-tests under the glass at most once per probe interval while scrolling, and once more when it stops', () => {
    vi.useFakeTimers()
    let now = 1000
    vi.spyOn(performance, 'now').mockImplementation(() => now)
    const hits = vi.fn((): Element[] => [])
    Object.defineProperty(document, 'elementsFromPoint', { value: hits, configurable: true })
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 700, width: 300, height: 54, right: 300, bottom: 754, x: 0, y: 700, toJSON: () => ({}) } as DOMRect)
    render(
      <main id="main-content">
        <Dock />
      </main>,
    )
    scroll(100)
    expect(hits).toHaveBeenCalledTimes(4)
    hits.mockClear()
    for (let i = 1; i <= 6; i++) {
      now += 16
      scroll(100 + i * 40)
    }
    // Six frames in 96ms: no probe (the first frame before them probed).
    expect(hits).not.toHaveBeenCalled()
    now += PROBE_MS
    scroll(400)
    expect(hits).toHaveBeenCalledTimes(4)
    hits.mockClear()
    act(() => {
      vi.advanceTimersByTime(PROBE_MS)
      shellScroll.flush()
    })
    expect(hits).toHaveBeenCalledTimes(4)
    delete (document as unknown as Record<string, unknown>).elementsFromPoint
  })

  it('takes the dark look while a box dims the page, and gives it back when the box closes', async () => {
    const page = document.createElement('div')
    page.style.backgroundColor = 'rgb(255, 255, 255)'
    const scrim = document.createElement('div')
    scrim.className = 'ef-sheet-scrim'
    Object.defineProperty(document, 'elementsFromPoint', { value: () => (scrim.isConnected ? [scrim, page] : [page]), configurable: true })
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 700, width: 300, height: 54, right: 300, bottom: 754, x: 0, y: 700, toJSON: () => ({}) } as DOMRect)
    render(
      <main id="main-content">
        <Dock />
      </main>,
    )
    const settled = () =>
      act(async () => {
        await Promise.resolve()
        shellScroll.flush()
      })
    await settled()
    expect(shellScroll.get().dockLook).toBe('')
    document.body.appendChild(scrim)
    await settled()
    expect(shellScroll.get().dockLook).toBe('dark')
    // The white sheet slides up over the dock: measured again where it ends.
    const sheet = document.createElement('div')
    sheet.setAttribute('role', 'dialog')
    sheet.style.backgroundColor = 'rgb(255, 255, 255)'
    scrim.before(sheet)
    Object.defineProperty(document, 'elementsFromPoint', { value: () => [...(sheet.isConnected ? [sheet] : []), ...(scrim.isConnected ? [scrim] : []), page], configurable: true })
    sheet.dispatchEvent(Object.assign(new Event('transitionend', { bubbles: true }), { propertyName: 'transform' }))
    await settled()
    expect(shellScroll.get().dockLook).toBe('')
    sheet.remove()
    await settled()
    expect(shellScroll.get().dockLook).toBe('dark')
    scrim.remove()
    await settled()
    expect(shellScroll.get().dockLook).toBe('')
    delete (document as unknown as Record<string, unknown>).elementsFromPoint
  })

  it('measures again when the rows arrive and the page grows, and watches the next screen too', async () => {
    const dark = document.createElement('div')
    dark.style.backgroundColor = 'rgb(10, 10, 10)'
    let under: Element[] = []
    Object.defineProperty(document, 'elementsFromPoint', { value: () => under, configurable: true })
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 700, 300, 54))
    let grown: () => void = () => undefined
    const watched = new Set<Element>()
    const before = window.ResizeObserver
    window.ResizeObserver = class {
      constructor(cb: () => void) {
        grown = cb
      }
      observe = (el: Element) => void watched.add(el)
      unobserve = (el: Element) => void watched.delete(el)
      disconnect = () => watched.clear()
    }
    vi.useFakeTimers()
    try {
      render(
        <main id="main-content">
          <Dock />
        </main>,
      )
      act(() => shellScroll.flush())
      expect(shellScroll.get().dockLook).toBe('')
      under = [dark]
      act(() => {
        grown()
        vi.advanceTimersByTime(PROBE_MS)
        shellScroll.flush()
      })
      expect(shellScroll.get().dockLook).toBe('dark')
      const next = document.createElement('section')
      document.getElementById('main-content')!.appendChild(next)
      await act(async () => undefined)
      expect(watched).toContain(next)
      next.remove()
    } finally {
      window.ResizeObserver = before
      Reflect.deleteProperty(document, 'elementsFromPoint')
    }
  })

  it('removes the listener with its last reader', () => {
    const { unmount } = render(
      <main id="main-content">
        <Bar />
      </main>,
    )
    const pane = document.getElementById('main-content')!
    const removed = vi.spyOn(pane, 'removeEventListener')
    unmount()
    expect(removed).toHaveBeenCalledWith('scroll', expect.any(Function))
  })
})

describe('nextDockCondensed (spec §4.3, board D2)', () => {
  it('scrolling down past the top condenses; scrolling up brings the dock back', () => {
    expect(nextDockCondensed(false, 200, 12)).toBe(true)
    expect(nextDockCondensed(true, 180, -12)).toBe(false)
  })

  it('near the top the dock is always full', () => {
    expect(nextDockCondensed(true, DOCK_TOP_ZONE - 1, 40)).toBe(false)
    expect(nextDockCondensed(true, 0, 0)).toBe(false)
  })

  it('a step of a few pixels, or none, keeps the state it had', () => {
    for (const condensed of [true, false]) {
      expect(nextDockCondensed(condensed, 300, DOCK_SCROLL_STEP)).toBe(condensed)
      expect(nextDockCondensed(condensed, 300, -DOCK_SCROLL_STEP)).toBe(condensed)
      expect(nextDockCondensed(condensed, 300, 0)).toBe(condensed)
    }
  })
})
