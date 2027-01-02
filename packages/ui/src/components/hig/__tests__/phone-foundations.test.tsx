/**
 * Phone experience foundations (#758, epic #756 P0).
 *
 * Load-bearing behaviours:
 * - The page frame's root title is 28 / 34; its compact bar is transparent at
 *   rest and fills with glass, a hairline and the centred title past 28. A
 *   pushed screen has "‹ {previous}" in the bar from the first frame and its
 *   26 / 32 title under a 13 / 600 line below it; it publishes its actions.
 * - The sticky accessory takes the glass and the hairline when stuck, and the
 *   bar above it drops the hairline (L4).
 * - ListToolbar: search "Search {list}", a 44px filter button that turns
 *   tint-soft with a count badge, removable chips named "Remove filter {name}".
 * - FilterSheet: Reset · Filters · Done, chips with a check when selected, a
 *   live "Show N results"; filters are OR within a group and AND across.
 * - The empty state says "No {list} match these filters" and clears them.
 * - Today cards: 280 × 212 brand and crayon variants; page dots follow the row.
 * - Avatars overlap by 4px; rows and tiles take §3.3 on phones only.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetViewport, setDesktop, setLandscapePhone, setPhone } from '../../../../../../test-utils/phone'
import { cleanup, act, fireEvent, render, screen, within } from '@testing-library/react'
import { useState, type ReactNode } from 'react'
import { Check, ClipboardCheck, Coins, GraduationCap } from 'lucide-react'
import { i18n, initI18n } from '@edforge/i18n'
import { getPhoneChrome } from '@edforge/config/phone-chrome'
import { setDockOwnsBack } from '@edforge/config/dock-place'
import {
  AvatarStack,
  FilterSheet,
  GroupedList,
  ListFilterEmpty,
  ListRow,
  ListToolbar,
  MobileCardRow,
  MobilePageFrame,
  OverviewTile,
  PageDots,
  StatTile,
  TodayCard,
  TodayCardRow,
  appliedFilters,
  applyFilters,
  removeFilter,
  type FilterSheetSection,
  type FilterValue,
} from '..'
import { shellScroll } from '../../../hooks/useShellScroll'
import { PHONE_QUERY } from '../../../hooks/useBreakpoint'

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => setPhone())

afterEach(async () => {
  cleanup()
  resetViewport()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  if (i18n.language !== 'en') await i18n.changeLanguage('en')
})

const box = (top: number, height: number, width = 375) => ({ top, bottom: top + height, left: 0, right: width, width, height, x: 0, y: top, toJSON: () => ({}) }) as DOMRect

/**
 * The shell's content pane around the frame, laid out as on a 375 × 812
 * phone: the bar stuck at the top (52 tall) and the large title 8 to 44 down
 * the content. `scrollTo(y)` scrolls the pane and runs the scroll owner's frame.
 */
function scroller() {
  let y = 0
  const real = HTMLElement.prototype.getBoundingClientRect
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    if (this.id === 'main-content') return box(0, 812)
    if (this.hasAttribute('data-top-bar')) return box(0, 52)
    if (this.tagName === 'H1') return box(8 - y, 36, 343)
    return real.call(this)
  })
  return {
    scrollTo: (next: number) =>
      act(() => {
        y = next
        const pane = document.getElementById('main-content')!
        pane.scrollTop = next
        pane.dispatchEvent(new Event('scroll'))
        shellScroll.flush()
      }),
  }
}

const bar = (container: HTMLElement) => container.querySelector('[data-top-bar]') as HTMLElement

// ---------------------------------------------------------------------------
// Page frame
// ---------------------------------------------------------------------------

describe('MobilePageFrame, upright (#756 §5)', () => {
  it('draws the root title in the display face at 30 / 36 (ef-ltitle), with padding 0 16 8', () => {
    render(
      <main id="main-content" style={{ overflowY: 'auto' }}>
        <MobilePageFrame title="Students">
          <p>list</p>
        </MobilePageFrame>
      </main>,
    )
    const title = screen.getByRole('heading', { level: 1, name: 'Students' })
    expect(title).toHaveClass('ef-ltitle')
    expect(title.parentElement?.parentElement).toHaveClass('px-4', 'pb-2')
  })

  it('offers a place for the school line right under the large title, before its line, only when asked', () => {
    const view = (schoolLine: boolean) => (
      <MobilePageFrame title="Students" subtitle="272 active" schoolLine={schoolLine}>
        <p>list</p>
      </MobilePageFrame>
    )
    const { container, rerender } = render(view(false))
    expect(container.querySelector('[data-page-school-line]')).toBeNull()
    rerender(view(true))
    const title = screen.getByRole('heading', { level: 1, name: 'Students' })
    const place = title.nextElementSibling
    expect(place).toHaveAttribute('data-page-school-line')
    expect(place?.nextElementSibling).toHaveTextContent('272 active')
  })

  it('keeps the top bar clear at rest, raises its scroll edge over 28 and shows the title once the large title is under it (D3, R-45)', () => {
    const { scrollTo } = scroller()
    const { container } = render(
      <main id="main-content" style={{ overflowY: 'auto' }}>
        <MobilePageFrame title="Students">
          <p>list</p>
        </MobilePageFrame>
      </main>,
    )
    const compact = bar(container)
    expect(compact).toHaveClass('ef-bar', 'sticky', 'top-0', 'h-[calc(var(--safe-top)+52px)]', '-mb-[calc(var(--safe-top)+52px)]')
    expect(compact.className).not.toMatch(/ef-glass/)
    expect(within(compact).getByText('Students')).toHaveClass('opacity-0', 'text-phone-body', 'font-semibold', 'text-center')

    scrollTo(14)
    expect(compact.style.getPropertyValue('--edge')).toBe('0.500')
    expect(compact).toHaveAttribute('data-titled', 'false')
    // The title's bottom (42) is under the bar's (44) from the first pixels; the bar waits for 16.
    scrollTo(16)
    expect(compact).toHaveAttribute('data-titled', 'false')
    scrollTo(17)
    expect(compact).toHaveAttribute('data-titled', 'true')
    expect(within(compact).getByText('Students')).toHaveClass('opacity-100')
    scrollTo(40)
    expect(compact.style.getPropertyValue('--edge')).toBe('1.000')

    scrollTo(0)
    expect(compact).toHaveAttribute('data-titled', 'false')
    expect(compact.style.getPropertyValue('--edge')).toBe('0.000')
  })

  it('a pushed screen has "‹ {previous}" in the bar from the first frame, and its title and line below the bar (D7)', () => {
    const { container } = render(
      <main id="main-content" style={{ overflowY: 'auto' }}>
        <MobilePageFrame title="Class 7 B" subtitle="Grade 7 · you teach Science" back={{ label: 'Classes', href: '/academics/classrooms' }}>
          <p>rows</p>
        </MobilePageFrame>
      </main>,
    )
    const compact = bar(container)
    const back = within(compact).getByRole('link', { name: 'Classes' })
    expect(back).toHaveAttribute('href', '/academics/classrooms')
    expect(back).toHaveClass('ef-glass-clear-control', 'h-9', 'rounded-full', 'text-[rgb(var(--text-primary))]')
    expect(back.querySelector('svg')).toHaveClass('h-6', 'w-6', 'text-[rgb(var(--tint))]')
    expect(compact).not.toHaveClass('-mb-[calc(var(--safe-top)+52px)]')

    const title = screen.getByRole('heading', { level: 1, name: 'Class 7 B' })
    expect(title).toHaveClass('ef-display', 'text-phone-title2', 'leading-8')
    const line = screen.getByText('Grade 7 · you teach Science')
    expect(line).toHaveClass('text-phone-footnote', 'font-semibold')
    expect(line.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(compact.compareDocumentPosition(line) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('while the dock holds Back, a pushed screen’s title takes the bar’s place with its line under it (DK-16)', () => {
    setDockOwnsBack(true)
    const pushedPage = (trailing?: ReactNode) => (
      <MobilePageFrame title="Fee setup" subtitle="2026–27 · billed monthly" back={{ label: 'Settings', href: '/settings' }} trailing={trailing}>
        <p>rows</p>
      </MobilePageFrame>
    )
    const { container, rerender } = render(pushedPage())
    const compact = bar(container)
    expect(compact).toHaveClass('-mb-[calc(var(--safe-top)+52px)]')
    expect(within(compact).queryByRole('link')).not.toBeInTheDocument()
    const title = screen.getByRole('heading', { level: 1, name: 'Fee setup' })
    expect(title).toHaveClass('ef-ltitle')
    const line = screen.getByText('2026–27 · billed monthly')
    expect(title.compareDocumentPosition(line) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

    // A bar with a button keeps its place, and the title stays under it.
    rerender(pushedPage(<button type="button">More</button>))
    expect(bar(container)).not.toHaveClass('-mb-[calc(var(--safe-top)+52px)]')
    expect(screen.getByRole('heading', { level: 1, name: 'Fee setup' })).toHaveClass('text-phone-title2')
    act(() => setDockOwnsBack(false))
  })

  it('a pushed screen shows the frame and title at once with skeleton rows while loading (SH-5)', () => {
    render(
      <MobilePageFrame title="Class 7 B" back={{ label: 'Classes', href: '/c' }} state="loading">
        <p>rows</p>
      </MobilePageFrame>,
    )
    expect(screen.getByRole('link', { name: 'Classes' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Class 7 B' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Loading')
    expect(screen.queryByText('rows')).not.toBeInTheDocument()
  })

  it('publishes a pushed screen’s primary action and one secondary for the dock', () => {
    const take = vi.fn()
    render(
      <MobilePageFrame
        title="Class 7 B"
        back={{ label: 'Classes', href: '/c' }}
        primaryAction={{ label: 'Take attendance', icon: Check, onPress: take }}
        secondaryAction={{ label: 'Enter marks', onPress: vi.fn(), enabled: false }}
      >
        <p>rows</p>
      </MobilePageFrame>,
    )
    const chrome = getPhoneChrome()
    expect(chrome?.chrome).toBe('pushed')
    expect(chrome?.primaryAction).toMatchObject({ label: 'Take attendance', icon: Check })
    expect(chrome?.secondaryAction).toMatchObject({ label: 'Enter marks', enabled: false })
    chrome?.primaryAction?.onPress()
    expect(take).toHaveBeenCalledTimes(1)
    // The frame draws neither: the dock does.
    expect(screen.queryByRole('button', { name: 'Take attendance' })).not.toBeInTheDocument()
  })

  it('a root screen never publishes actions; it tells the shell it has a sticky accessory', () => {
    render(
      <MobilePageFrame chrome="root" title="Students" accessory={<input aria-label="Search students" />} primaryAction={{ label: 'Add', onPress: vi.fn() }}>
        <p>list</p>
      </MobilePageFrame>,
    )
    expect(getPhoneChrome()).toMatchObject({ chrome: 'root', accessory: true })
    expect(getPhoneChrome()?.primaryAction).toBeUndefined()
  })

  it('the toolbar sticks under the bar on the page ground, with no fill of its own, so it can join the bar’s glass (L4)', () => {
    const { container } = render(
      <main id="main-content" style={{ overflowY: 'auto' }}>
        <MobilePageFrame title="Students" accessory={<input aria-label="Search students" />}>
          <p>list</p>
        </MobilePageFrame>
      </main>,
    )
    const toolbar = container.querySelector('[data-accessory]') as HTMLElement
    expect(toolbar).toHaveClass('sticky', 'top-[calc(var(--safe-top)+52px)]', 'z-20')
    expect(toolbar.className).not.toMatch(/\bbg-|ef-glass/)
  })

  it('a phone on its side gets the same clear bar with "‹ {previous}" and the title below it', () => {
    setLandscapePhone()
    const { container } = render(
      <MobilePageFrame title="Class 7 B" back={{ label: 'Classes', href: '/c' }}>
        <p>rows</p>
      </MobilePageFrame>,
    )
    const compact = bar(container)
    expect(within(compact).getByRole('link', { name: 'Classes' })).toHaveClass('ef-glass-clear-control', 'h-9', 'rounded-full')
    expect(screen.getByRole('heading', { level: 1, name: 'Class 7 B' })).toHaveClass('ef-display', 'text-phone-title2')
  })

  it('leaves tablet and desktop untouched', () => {
    setDesktop()
    const { container } = render(
      <MobilePageFrame title="Students" desktopHeader={<header>desktop header</header>} accessory={<input aria-label="Search" />}>
        <p>list</p>
      </MobilePageFrame>,
    )
    expect(container.innerHTML).toBe('<header>desktop header</header><p>list</p>')
  })
})

// ---------------------------------------------------------------------------
// List toolbar, filter sheet, empty state
// ---------------------------------------------------------------------------

describe('ListToolbar (#756 §6.5)', () => {
  it('at rest: "Search {list}", a neutral 44 × 44 filter button that opens a dialog, no badge, no chips', () => {
    const onOpenFilters = vi.fn()
    render(<ListToolbar listName="students" search="" onSearch={vi.fn()} chips={[]} onRemoveChip={vi.fn()} onOpenFilters={onOpenFilters} />)
    const search = screen.getByRole('searchbox', { name: 'Search students' })
    expect(search).toHaveAttribute('placeholder', 'Search students')
    expect(search).toHaveClass('text-base')
    expect(search.parentElement).toHaveClass('h-11', 'rounded-xl', 'flex-1')
    const button = screen.getByRole('button', { name: 'Filters' })
    expect(button).toHaveAttribute('aria-haspopup', 'dialog')
    expect(button).toHaveClass('h-11', 'w-11', 'rounded-xl', 'bg-[rgb(var(--background-tertiary))]')
    expect(button).toHaveAttribute('data-filters-on', 'false')
    expect(button.querySelector('span')).toBeNull()
    expect(screen.queryByRole('group', { name: 'Filters' })).not.toBeInTheDocument()
    fireEvent.click(button)
    expect(onOpenFilters).toHaveBeenCalledTimes(1)
  })

  it('desktop (S8-13): the drawn 40-high search box at up to 320 px, its own accessible name and length cap, then controls and end', () => {
    render(
      <ListToolbar
        layout="desktop"
        listName="classes"
        placeholder="Class or room"
        searchLabel="Search classes"
        maxLength={100}
        search=""
        onSearch={vi.fn()}
        chips={[]}
        onRemoveChip={vi.fn()}
        controls={<button type="button">Teacher</button>}
        end={<button type="button">Export</button>}
      />,
    )
    const search = screen.getByRole('searchbox', { name: 'Search classes' })
    expect(search).toHaveAttribute('placeholder', 'Class or room')
    expect(search).toHaveAttribute('maxLength', '100')
    expect(search).toHaveClass('text-phone-subhead')
    expect(search.parentElement).toHaveClass('h-10', 'touch:h-11', 'rounded-xl', 'bg-background-tertiary')
    expect(search.closest('[role="search"]')).toHaveClass('max-w-80')
    expect(screen.getByRole('button', { name: 'Teacher' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Export' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Filters' })).not.toBeInTheDocument()
  })

  it('with filters on: the button turns tint-soft with a count badge in the tint, and each chip removes its filter', () => {
    const onRemoveChip = vi.fn()
    render(
      <ListToolbar
        listName="classes"
        search=""
        onSearch={vi.fn()}
        chips={[
          { id: 'when:rest', label: 'Rest of the week' },
          { id: 'needs:attendance', label: 'Attendance not taken' },
        ]}
        onRemoveChip={onRemoveChip}
        onOpenFilters={vi.fn()}
      />,
    )
    const button = screen.getByRole('button', { name: 'Filters, 2 on' })
    expect(button).toHaveClass('bg-[rgb(var(--tint-soft))]', 'text-[rgb(var(--tint-ink))]')
    const badge = button.querySelector('span') as HTMLElement
    expect(badge).toHaveTextContent('2')
    expect(badge).toHaveClass('bg-[rgb(var(--tint))]', 'h-4.5', 'min-w-4.5')

    const chips = screen.getByRole('group', { name: 'Filters' })
    const remove = within(chips).getByRole('button', { name: 'Remove filter Attendance not taken' })
    expect(remove).toHaveClass('h-11')
    expect(remove.firstElementChild).toHaveClass('h-8', 'bg-[rgb(var(--tint-soft))]')
    fireEvent.click(remove)
    expect(onRemoveChip).toHaveBeenCalledWith('needs:attendance')
  })

  it('searches through the SearchBar’s debounce', () => {
    vi.useFakeTimers()
    const onSearch = vi.fn()
    render(<ListToolbar listName="students" search="" onSearch={onSearch} chips={[]} onRemoveChip={vi.fn()} onOpenFilters={vi.fn()} />)
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'asha' } })
    act(() => void vi.advanceTimersByTime(300))
    expect(onSearch).toHaveBeenLastCalledWith('asha')
    vi.useRealTimers()
  })
})

interface Student {
  name: string
  section: string
  absent: boolean
  feeOverdue: boolean
}

const STUDENTS: Student[] = [
  { name: 'Asha K.', section: '7A', absent: false, feeOverdue: true },
  { name: 'Bibek T.', section: '7B', absent: true, feeOverdue: false },
  { name: 'Chandra M.', section: '7B', absent: false, feeOverdue: false },
  { name: 'Dipa S.', section: '7A', absent: true, feeOverdue: true },
]

const SECTIONS: FilterSheetSection[] = [
  { id: 'class', label: 'Class', type: 'multi', options: [{ value: '7B', label: 'Grade 7 B' }, { value: '7A', label: 'Grade 7 A' }] },
  { id: 'status', label: 'Status', type: 'multi', options: [{ value: 'absent', label: 'Absent today' }, { value: 'fee', label: 'Fee overdue' }] },
]

const MATCH = {
  class: (s: Student, option: string) => s.section === option,
  status: (s: Student, option: string) => (option === 'absent' ? s.absent : s.feeOverdue),
}

describe('filter logic: OR within a group, AND across groups', () => {
  it('narrows by every group that has a choice', () => {
    expect(applyFilters(STUDENTS, {}, MATCH)).toHaveLength(4)
    expect(applyFilters(STUDENTS, { status: ['absent'] }, MATCH).map((s) => s.name)).toEqual(['Bibek T.', 'Dipa S.'])
    // OR within Status
    expect(applyFilters(STUDENTS, { status: ['absent', 'fee'] }, MATCH)).toHaveLength(3)
    // AND across Class and Status
    expect(applyFilters(STUDENTS, { class: ['7B'], status: ['absent'] }, MATCH).map((s) => s.name)).toEqual(['Bibek T.'])
    expect(applyFilters(STUDENTS, { class: ['7B'], status: ['fee'] }, MATCH)).toHaveLength(0)
  })

  it('a single group at its reset value narrows nothing and shows no chip; removing a chip resets it', () => {
    const sections: FilterSheetSection[] = [
      { id: 'who', label: 'Show', type: 'single', options: [{ value: 'owes', label: 'Owes money' }, { value: 'all', label: 'Everyone' }] },
      ...SECTIONS,
    ]
    const reset = { who: 'all' }
    const value: FilterValue = { who: 'owes', status: ['absent', 'fee'] }
    expect(appliedFilters(sections, value, reset)).toEqual([
      { id: 'who:owes', label: 'Owes money' },
      { id: 'status:absent', label: 'Absent today' },
      { id: 'status:fee', label: 'Fee overdue' },
    ])
    expect(appliedFilters(sections, { who: 'all' }, reset)).toEqual([])
    expect(removeFilter(value, 'who:owes', reset)).toEqual({ who: 'all', status: ['absent', 'fee'] })
    expect(removeFilter(value, 'status:absent', reset)).toEqual({ who: 'owes', status: ['fee'] })
  })
})

describe('FilterSheet (#756 §6.5, L1)', () => {
  function Harness({ onApply = vi.fn(), onClose = vi.fn() }: { onApply?: (v: FilterValue) => void; onClose?: () => void }) {
    return (
      <FilterSheet
        open
        onClose={onClose}
        sections={SECTIONS}
        value={{ status: ['absent'] }}
        onApply={onApply}
        resultCount={(draft) => applyFilters(STUDENTS, draft, MATCH).length}
      />
    )
  }

  it('reads Reset · Filters · Done over labelled groups of chips; a selected chip is tint-soft with a ring and a check', async () => {
    render(<Harness />)
    const dialog = screen.getByRole('dialog', { name: 'Filters' })
    expect(within(dialog).getByRole('heading', { level: 2, name: 'Filters' })).toHaveClass('text-phone-body', 'font-semibold')
    expect(within(dialog).getByRole('button', { name: 'Reset' })).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Done' })).toHaveClass('font-semibold')
    const status = within(dialog).getByRole('group', { name: 'Status' })
    const on = within(status).getByRole('checkbox', { name: 'Absent today' })
    expect(on).toHaveAttribute('aria-checked', 'true')
    expect(on).toHaveClass('h-11', 'rounded-[22px]', 'px-4', 'text-phone-subhead', 'font-medium', 'bg-[rgb(var(--tint-soft))]', 'shadow-[inset_0_0_0_1.5px_rgb(var(--tint))]')
    expect(on.querySelector('svg')).not.toBeNull()
    const off = within(status).getByRole('checkbox', { name: 'Fee overdue' })
    // On a phone the ring is the spec's one hairline, --border-primary at 15 % (§3.1, F5);
    // tablet and desktop keep the separator ring.
    expect(off).toHaveClass(
      'bg-[rgb(var(--background-secondary))]',
      'shadow-[inset_0_0_0_0.5px_rgb(var(--separator))]',
      'phone:shadow-[inset_0_0_0_0.5px_rgb(var(--border-primary)/0.15)]',
    )
    expect(off.querySelector('svg')).toBeNull()
    await act(async () => {})
  })

  it('counts "Show N results" live as chips change, OR within a group and AND across', async () => {
    render(<Harness />)
    const show = () => screen.getByRole('button', { name: /^Show \d+ results?$/ })
    expect(show()).toHaveTextContent('Show 2 results')
    expect(show()).toHaveClass('h-13', 'rounded-[26px]', 'bg-[rgb(var(--tint))]')
    fireEvent.click(screen.getByRole('checkbox', { name: 'Fee overdue' }))
    expect(show()).toHaveTextContent('Show 3 results')
    fireEvent.click(screen.getByRole('checkbox', { name: 'Grade 7 B' }))
    expect(show()).toHaveTextContent('Show 1 result')
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }))
    expect(show()).toHaveTextContent('Show 4 results')
    await act(async () => {})
  })

  it('applies once, with Done or Show, and closes', () => {
    const onApply = vi.fn()
    const onClose = vi.fn()
    const { unmount } = render(<Harness onApply={onApply} onClose={onClose} />)
    fireEvent.click(screen.getByRole('checkbox', { name: 'Grade 7 A' }))
    expect(onApply).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(onApply).toHaveBeenCalledWith({ status: ['absent'], class: ['7A'] })
    expect(onClose).toHaveBeenCalledTimes(1)
    unmount()
  })
})

describe('ListFilterEmpty (L3)', () => {
  it('says nothing matches in 17 / 600 and clears the filters', () => {
    const onClear = vi.fn()
    render(<ListFilterEmpty listName="classes" onClear={onClear} />)
    expect(screen.getByText('No classes match these filters')).toHaveClass('text-phone-body', 'font-semibold')
    const clear = screen.getByRole('button', { name: 'Clear filters' })
    expect(clear).toHaveClass('h-11', 'rounded-[22px]', 'bg-[rgb(var(--tint-soft))]')
    fireEvent.click(clear)
    expect(onClear).toHaveBeenCalledTimes(1)
  })

  it('a list with filters goes from rows to the empty state and back, never blank', () => {
    function List() {
      const [value, setValue] = useState<FilterValue>({ class: ['7B'], status: ['fee'] })
      const rows = applyFilters(STUDENTS, value, MATCH)
      const chips = appliedFilters(SECTIONS, value)
      return (
        <>
          <ListToolbar listName="students" search="" onSearch={vi.fn()} chips={chips} onRemoveChip={(id) => setValue((v) => removeFilter(v, id))} onOpenFilters={vi.fn()} />
          {rows.length === 0 ? <ListFilterEmpty listName="students" onClear={() => setValue({})} /> : rows.map((r) => <p key={r.name}>{r.name}</p>)}
        </>
      )
    }
    render(<List />)
    expect(screen.getByText('No students match these filters')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Remove filter Fee overdue' }))
    expect(screen.getByText('Bibek T.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Filters, 1 on' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Remove filter Grade 7 B' }))
    expect(screen.getAllByText(/\./)).toHaveLength(4)
    expect(screen.getByRole('button', { name: 'Filters' })).toBeInTheDocument()
  })
})

// ---------------------------------------------------------------------------
// Today cards
// ---------------------------------------------------------------------------

describe('Today card variants (#756 §6.1, T1)', () => {
  it('the brand card is 280 × 212 on the brand gradient with white text and a white button', () => {
    render(
      <TodayCard
        variant="brand"
        icon={ClipboardCheck}
        eyebrow="Attendance"
        title="92% present"
        subtitle="561 of 610 students · 38 of 40 classes marked"
        action={{ label: 'See the 2 classes', href: '/academics/classrooms' }}
      />,
    )
    // The label inherits the card's white; without text-inherit the base h2 rule paints it text-primary (#777 QA bug 1).
    expect(screen.getByRole('heading', { level: 2, name: 'Attendance' })).toHaveClass('text-phone-subhead', 'font-semibold', 'text-inherit')
    const figure = screen.getByText('92% present')
    expect(figure.tagName).toBe('P')
    expect(figure).toHaveClass('ef-display', 'text-phone-figure', 'leading-9.5', 'tabular-nums')
    const card = figure.closest('section')!
    expect(card).toHaveClass('w-70', 'h-53', 'rounded-[26px]', 'px-4', 'pt-4', 'pb-3.5', 'snap-start', 'bg-[image:var(--brand-gradient)]', 'text-[rgb(var(--text-on-accent))]')
    // White like the figure, at 4.5:1 on every stop of the gradient (spec §9, F8).
    expect(screen.getByText(/561 of 610/)).toHaveClass('text-sm', 'leading-4.75', 'min-h-9.5', 'line-clamp-2', 'text-inherit')
    const button = screen.getByRole('link', { name: 'See the 2 classes' })
    expect(button).toHaveClass('h-11', 'rounded-[22px]', 'px-4', 'text-phone-subhead', 'font-semibold', 'bg-[rgb(var(--text-on-accent))]', 'text-[rgb(var(--brand-ink))]')
    expect(card.querySelector('[aria-hidden="true"]')).toHaveClass('h-8', 'w-8', 'rounded-[10px]')
  })

  it('a crayon card is its soft fill and ink, with a crayon chip and a cell-coloured button', () => {
    const onPress = vi.fn()
    render(<TodayCard variant="gold" icon={Coins} eyebrow="Fees today" title="NPR 1,84,500" subtitle="23 payments · 6 overdue accounts" action={{ label: 'Open Finance', onPress }} />)
    expect(screen.queryByRole('heading', { name: 'NPR 1,84,500' })).toBeNull()
    const label = screen.getByRole('heading', { name: 'Fees today' })
    expect(label).toHaveClass('text-inherit')
    const card = label.closest('section')!
    expect(card).toHaveClass('bg-[rgb(var(--crayon-gold-soft))]', 'text-[rgb(var(--crayon-gold-ink))]')
    expect(card.querySelector('[aria-hidden="true"]')).toHaveClass('bg-[rgb(var(--crayon-gold))]')
    const button = screen.getByRole('button', { name: 'Open Finance' })
    expect(button).toHaveClass('bg-[rgb(var(--background-secondary))]', 'text-[rgb(var(--crayon-gold-ink))]')
    fireEvent.click(button)
    expect(onPress).toHaveBeenCalledTimes(1)
  })

  it('the row snaps to start and its page dots follow the card in view', () => {
    const observed = { callback: (() => {}) as IntersectionObserverCallback, targets: [] as Element[] }
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(cb: IntersectionObserverCallback) {
          observed.callback = cb
        }
        observe(el: Element) {
          observed.targets.push(el)
        }
        disconnect() {}
      },
    )
    render(
      <TodayCardRow label="Today">
        <TodayCard variant="brand" title="92% present" />
        <TodayCard variant="gold" title="NPR 1,84,500" />
        <TodayCard variant="orange" title="6 staff" />
      </TodayCardRow>,
    )
    const row = screen.getByRole('group', { name: 'Today' })
    expect(row).toHaveClass('snap-x', 'snap-mandatory', 'overflow-x-auto', 'gap-3', 'px-4')
    const dots = () => Array.from(row.parentElement!.querySelectorAll('[data-active]'))
    expect(dots()).toHaveLength(3)
    expect(dots()[0]).toHaveClass('w-4.5', 'bg-[rgb(var(--tint))]')
    const cards = Array.from(row.children).slice(0, 3)
    act(() => {
      observed.callback(
        cards.map((target, i) => ({ target, intersectionRatio: i === 1 ? 1 : i === 0 ? 0.1 : 0.3 }) as unknown as IntersectionObserverEntry),
        {} as IntersectionObserver,
      )
    })
    expect(observed.targets).toEqual(cards)
    expect(dots()[0]).toHaveClass('w-1.75')
    expect(dots()[1]).toHaveAttribute('data-active', 'true')
  })

  it('page dots are 7px, the active one 18px wide, gap 6, and change over 250 ms unless motion is reduced', () => {
    const { container } = render(<PageDots count={4} active={2} />)
    const wrap = container.firstElementChild as HTMLElement
    expect(wrap).toHaveClass('gap-1.5')
    expect(wrap).toHaveAttribute('aria-hidden', 'true')
    const dot = wrap.children[2]
    expect(dot).toHaveClass('h-1.75', 'w-4.5', 'duration-[250ms]', 'motion-reduce:transition-none')
  })

  it('the legacy moment card is unchanged without a variant', () => {
    render(<TodayCard area="academics" title="38 of 41 classes marked" />)
    expect(screen.getByRole('heading', { name: '38 of 41 classes marked' }).closest('section')).toHaveClass('bg-[rgb(var(--area-academics-soft))]', 'rounded-[22px]')
  })
})

// ---------------------------------------------------------------------------
// Avatars, rows, tiles
// ---------------------------------------------------------------------------

describe('AvatarStack (A-5)', () => {
  it('overlaps faces and the remainder by 4px on a phone, so initials are never clipped; tablet and desktop keep 10px', () => {
    render(<AvatarStack people={[{ name: 'Asha K.' }, { name: 'Bibek T.' }]} total={34} label="34 students" />)
    const stack = screen.getByRole('img', { name: '34 students' })
    const [first, second, rest] = Array.from(stack.children)
    expect(first.className).not.toMatch(/-ms-/)
    expect(second).toHaveClass('phone:-ms-1', '-ms-2.5')
    expect(rest).toHaveClass('phone:-ms-1', '-ms-2.5')
    expect(rest).toHaveTextContent('+32')
  })
})

describe('rows and tiles (#756 §3.3)', () => {
  it('a grouped list is radius 12 with 1px separators at every width, like the kit (.ef-group)', () => {
    render(
      <GroupedList aria-label="Needs you">
        <ListRow title="2 classes haven’t taken attendance" icon={GraduationCap} iconTone="violet" href="/c" />
        <ListRow title="Asha K." subtitle="Roll 1" href="/s" />
      </GroupedList>,
    )
    const list = screen.getByRole('list')
    expect(list).toHaveClass('rounded-xl', 'divide-y')
    expect(list.className).not.toMatch(/phone:(rounded|divide)/)
    const [needs, person] = within(list).getAllByRole('link')
    expect(needs).toHaveClass('min-h-12', 'phone:min-h-13', 'phone:px-fixed-14', 'py-2')
    expect(person).toHaveClass('phone:min-h-14')
    const chip = needs.querySelector('[data-tone="violet"]') as HTMLElement
    expect(chip).toHaveClass('h-7.5', 'w-7.5', 'rounded-lg', 'bg-[rgb(var(--crayon-violet))]', /* allow-hardcoded-color: the crayon chip's white icon */ 'text-white')
    expect(chip.querySelector('svg')).toHaveClass('h-4', 'w-4')
  })

  it('a list section header is the group-header style (13/18 semibold, secondary ink, sentence case) at every width (DL T-2, F-10)', () => {
    render(
      <GroupedList header="Grade 7 B · 34 students">
        <MobileCardRow title="Asha K." meta="Roll 1" href="/a" />
      </GroupedList>,
    )
    const header = screen.getByRole('heading', { name: 'Grade 7 B · 34 students' })
    expect(header).toHaveClass('ef-hig-section-header', 'font-semibold', 'px-4', 'pb-1.5')
    expect(header).not.toHaveClass('text-xs', 'text-[rgb(var(--text-tertiary))]')
  })

  it('a card row is 56 with a meta line in phone portrait and 52 without', () => {
    render(
      <GroupedList aria-label="Students">
        <MobileCardRow title="Asha K." meta="Roll 1" href="/a" />
        <MobileCardRow title="Bibek T." href="/b" />
      </GroupedList>,
    )
    const [withMeta, without] = screen.getAllByRole('link')
    expect(withMeta).toHaveClass('phone:min-h-14', 'phone:px-3.5')
    expect(without).toHaveClass('phone:min-h-13')
    expect(within(withMeta).getByText('Asha K.')).toHaveClass('phone:text-phone-subhead')
  })

  it('a status pill is padding 4 9 and fully rounded in phone portrait', () => {
    render(
      <GroupedList aria-label="Classes">
        <ListRow title="7 B" status={{ tone: 'warning', label: 'Not taken' }} />
      </GroupedList>,
    )
    expect(screen.getByText('Not taken')).toHaveClass('phone:rounded-full', 'phone:px-2.25', 'phone:py-1')
  })

  it('a Needs you row keeps its title to one line with truncate; a name wraps by default (T-4)', () => {
    render(
      <GroupedList aria-label="Needs you">
        <ListRow title="2 exam results ready to publish" icon={GraduationCap} iconTone="violet" href="/e" truncate />
        <ListRow title="Asha K." href="/s" />
      </GroupedList>,
    )
    expect(screen.getByText('2 exam results ready to publish')).toHaveClass('block', 'truncate')
    expect(screen.getByText('Asha K.')).not.toHaveClass('truncate')
  })

  it('on its side a phone takes the same #756 row sizes: the rows use the phone: variant, which matches there', () => {
    setLandscapePhone()
    expect(window.matchMedia(PHONE_QUERY).matches).toBe(true)
    render(
      <GroupedList aria-label="Mixed">
        <ListRow title="7 B" subtitle="Grade 7" icon={GraduationCap} iconTone="violet" status={{ tone: 'warning', label: 'Not taken' }} href="/c" />
        <MobileCardRow title="Asha K." meta="Roll 1" trailing="Rs 1,200" href="/a" />
      </GroupedList>,
    )
    render(<AvatarStack people={[{ name: 'Asha K.' }, { name: 'Bibek T.' }]} total={34} label="34 students" />)
    const all = [screen.getByRole('list'), ...Array.from(document.body.querySelectorAll('*'))]
    const leaked = all.flatMap((el) => Array.from(el.classList).filter((c) => c.startsWith('phone:')))
    expect(leaked).toEqual(expect.arrayContaining(['phone:-ms-1']))
    expect(leaked.length).toBeGreaterThan(3)
  })

  it('an overview tile is min 128 high, padding 14, radius 20, and opens its place', () => {
    const onPress = vi.fn()
    render(<OverviewTile tone="teal" icon={GraduationCap} label="Classes" figure="40" note="2 not marked today" noteTone="warning" href="/academics/classrooms" onPress={onPress} />)
    const tile = screen.getByRole('link', { name: /Classes/ })
    expect(tile).toHaveClass('min-h-32', 'p-3.5', 'rounded-[20px]')
    expect(screen.getByText('40')).toHaveClass('text-phone-title2', 'leading-7.5', 'tabular-nums')
    expect(screen.getByText('2 not marked today')).toHaveClass('text-[rgb(var(--state-warning-fg))]')
    fireEvent.click(tile)
    expect(onPress).toHaveBeenCalledTimes(1)
  })

  it('a stat tile is padding 14, radius 20, its figure 22 / 28 in its tone', () => {
    render(<StatTile label="Overdue" figure="NPR 96,400" figureTone="danger" note="6 accounts" />)
    const figure = screen.getByText('NPR 96,400')
    expect(figure).toHaveClass('text-phone-title3', 'leading-7', 'text-[rgb(var(--state-danger-fg))]')
    expect(figure.parentElement).toHaveClass('p-3.5', 'rounded-[20px]')
  })
})

describe('Nepali', () => {
  it('the toolbar, sheet and empty state read their words from common.hig in ne', async () => {
    await i18n.changeLanguage('ne')
    render(
      <>
        <ListToolbar listName="विद्यार्थी" search="" onSearch={vi.fn()} chips={[{ id: 'status:absent', label: 'आज अनुपस्थित' }]} onRemoveChip={vi.fn()} onOpenFilters={vi.fn()} />
        <ListFilterEmpty listName="विद्यार्थी" onClear={vi.fn()} />
        <FilterSheet open onClose={vi.fn()} sections={SECTIONS} value={{}} onApply={vi.fn()} resultCount={4} />
      </>,
    )
    expect(screen.getByRole('searchbox', { name: 'विद्यार्थी खोज्नुहोस्' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'फिल्टर, १ लागू' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'फिल्टर हटाउनुहोस्: आज अनुपस्थित' })).toBeInTheDocument()
    expect(screen.getByText('यी फिल्टरसँग मिल्ने विद्यार्थी छैनन्')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'फिल्टर हटाउनुहोस्' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'भयो' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '४ नतिजा देखाउनुहोस्' })).toBeInTheDocument()
    await act(async () => {})
  })
})
