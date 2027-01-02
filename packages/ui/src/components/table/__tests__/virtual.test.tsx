/**
 * FS-15: virtual rows. A long list draws only the rows near the screen on
 * every view (grid, cards, phone), keeps the row count and the tab stop for
 * a screen reader, carries the keyboard to rows out of the page, keeps the
 * selection by id, and asks for the next page as its end comes near.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { initI18n } from '@edforge/i18n'
import { resetViewport, setDesktop, setPhone } from '../../../../../../test-utils/phone'
import { useListSelection } from '../../data-table/list-selection'
import { DataTable } from '../DataTable'
import { useTableUrlState } from '../url-state'
import { pupilSheet, type Pupil } from './harness'

const MANY: Pupil[] = Array.from({ length: 2412 }, (_, i) => ({
  id: `s${i}`,
  name: `Student ${String(i).padStart(4, '0')}`,
  grade: String(6 + (i % 2)),
  status: i % 9 === 0 ? 'absent' : 'in',
  guardian: `Guardian ${i}`,
}))

// jsdom has no layout: every drawn entry is 60px tall and the window 900px.
const rect = HTMLElement.prototype.getBoundingClientRect
let scrollY = 0
beforeAll(async () => {
  await initI18n().changeLanguage('en')
  HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
    const h = this.hasAttribute('data-index') ? 60 : 0
    return { x: 0, y: -scrollY, top: -scrollY, left: 0, right: 1200, bottom: h - scrollY, width: 1200, height: h, toJSON: () => ({}) } as DOMRect
  }
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: 900 })
  Object.defineProperty(document.documentElement, 'scrollHeight', { configurable: true, value: 60 * 2500 })
  window.scrollTo = ((opts: ScrollToOptions | number, y?: number) => {
    scrollY = typeof opts === 'number' ? (y ?? 0) : (opts.top ?? 0)
    Object.defineProperty(window, 'scrollY', { configurable: true, value: scrollY })
    Object.defineProperty(window, 'pageYOffset', { configurable: true, value: scrollY })
    window.dispatchEvent(new Event('scroll'))
  }) as typeof window.scrollTo
})
afterAll(async () => {
  HTMLElement.prototype.getBoundingClientRect = rect
  // The virtualizer clears "is scrolling" 150 ms after the last scroll; let that timer fire
  // while jsdom is still up, or it reaches React after teardown ("window is not defined").
  await new Promise((done) => setTimeout(done, 200))
})
beforeEach(() => {
  scrollY = 0
  window.scrollTo(0, 0)
})
afterEach(() => resetViewport())

function Big({ rows = MANY, view, onEndReached, loadingMoreLabel }: { rows?: Pupil[]; view?: 'list' | 'cards'; onEndReached?: () => void; loadingMoreLabel?: string }) {
  const [search, setSearch] = useState<Record<string, unknown>>({})
  const url = useTableUrlState(search, (n) => setSearch((s) => ({ ...s, ...n })), pupilSheet)
  const selection = useListSelection({ pageIds: rows.map((r) => r.id), total: rows.length })
  const [openId, setOpenId] = useState<string>()
  return (
    <DataTable
      sheet={pupilSheet}
      rows={rows}
      url={url}
      total={rows.length}
      selection={selection}
      openId={openId}
      onOpen={(p) => setOpenId(p?.id)}
      view={view}
      onView={() => undefined}
      onEndReached={onEndReached}
      loadingMoreLabel={loadingMoreLabel}
      searchDebounceMs={0}
    />
  )
}

const drawnRows = () => document.querySelectorAll('tr[data-row-id]')

describe('Virtual rows: the grid', () => {
  beforeEach(() => setDesktop())

  it('2,412 students draw fewer than 60 rows, and the grid still says how many rows it has', () => {
    render(<Big />)
    expect(drawnRows().length).toBeGreaterThan(10)
    expect(drawnRows().length).toBeLessThan(60)
    expect(screen.getByRole('grid', { name: 'Students' })).toHaveAttribute('aria-rowcount', '2413')
    expect(document.querySelector('[data-table-spacer]')).not.toBeNull()
  })

  it('the chosen view stands on the segment ground, lighter than its track in the dark', () => {
    render(<Big rows={MANY.slice(0, 2)} view="list" />)
    const [list, cards] = screen.getAllByRole('radio')
    expect(list!.className).toContain('bg-[rgb(var(--segment-selected))]')
    expect(cards!.className).not.toContain('--segment-selected')
  })

  it('a short list draws every row and no spacer', () => {
    render(<Big rows={MANY.slice(0, 40)} />)
    expect(drawnRows()).toHaveLength(40)
    expect(document.querySelector('[data-table-spacer]')).toBeNull()
  })

  it('scrolling draws the rows that come into view', () => {
    render(<Big />)
    act(() => window.scrollTo(0, 60 * 1000))
    const ids = Array.from(drawnRows()).map((r) => r.getAttribute('data-row-id'))
    expect(ids).toContain('s1005')
    expect(ids).not.toContain('s0')
    expect(drawnRows().length).toBeLessThan(60)
  })

  it('End carries focus to the last row, out of the page until then', async () => {
    render(<Big />)
    const first = document.querySelector<HTMLElement>('tr[data-row-id="s0"]')!
    first.focus()
    fireEvent.keyDown(first, { key: 'End' })
    await act(() => new Promise((r) => setTimeout(r, 80)))
    expect(document.activeElement).toHaveAttribute('data-row-id', 's2411')
    expect(document.activeElement).toHaveAttribute('aria-rowindex', '2413')
  })

  it('the tab stop stays on a drawn row once the active one scrolls away', () => {
    render(<Big />)
    act(() => window.scrollTo(0, 60 * 1500))
    const stops = document.querySelectorAll('tr[data-row-id][tabindex="0"]')
    expect(stops).toHaveLength(1)
  })

  it('a tick survives the row leaving the page and coming back', () => {
    render(<Big />)
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Student 0003' }))
    act(() => window.scrollTo(0, 60 * 1200))
    expect(screen.queryByRole('checkbox', { name: 'Select Student 0003' })).toBeNull()
    expect(screen.getByRole('group', { name: '1 selected' })).toBeInTheDocument()
    act(() => window.scrollTo(0, 0))
    expect(screen.getByRole('checkbox', { name: 'Select Student 0003' })).toBeChecked()
  })
})

describe('Virtual rows: cards and phone', () => {
  it('cards draw rows of cards near the screen only', () => {
    setDesktop()
    render(<Big view="cards" />)
    const cards = screen.getByRole('list', { name: 'Students' }).querySelectorAll('[data-row-id]')
    expect(cards.length).toBeGreaterThan(5)
    expect(cards.length).toBeLessThan(60)
  })

  it('a phone draws list rows near the screen only', () => {
    setPhone()
    render(<Big />)
    const items = screen.getByRole('list', { name: 'Students' }).querySelectorAll('[data-row-id]')
    expect(items.length).toBeGreaterThan(5)
    expect(items.length).toBeLessThan(60)
    // The review's rows draw no rule between them (.ef-rowitem has border 0): 56 apart, long list or short.
    expect(Array.from(items).filter((el) => el.classList.contains('border-t'))).toHaveLength(0)
  })
})

describe('A list the server pages', () => {
  it('asks for the next page as the end comes near in the list\'s own scroller, and says it is loading', () => {
    setDesktop()
    let seen: IntersectionObserverCallback | undefined
    let root: Element | Document | null | undefined
    const observe = vi.fn()
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(cb: IntersectionObserverCallback, options?: IntersectionObserverInit) {
          seen = cb
          root = options?.root
        }
        observe = observe
        disconnect() {}
        unobserve() {}
        takeRecords() {
          return []
        }
      },
    )
    try {
      const more = vi.fn()
      render(
        <main id="main-content" style={{ overflowY: 'auto' }}>
          <Big rows={MANY.slice(0, 100)} onEndReached={more} loadingMoreLabel="Loading more students…" />
        </main>,
      )
      expect(observe).toHaveBeenCalled()
      expect(root).toBe(document.getElementById('main-content'))
      act(() => seen!([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver))
      expect(more).toHaveBeenCalledTimes(1)
      expect(screen.getByText('Loading more students…')).toBeInTheDocument()
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
