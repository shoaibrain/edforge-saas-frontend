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
