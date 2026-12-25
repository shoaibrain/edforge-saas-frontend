/**
 * The one data view's wiring (#762, epic #756 P4), on top of the P0 primitives.
 *
 * Load-bearing behaviours:
 * - A list declares its groups once: the sheet offers only groups with
 *   options, the applied value keeps only offered options (no filter without
 *   a chip), and the same matchers give the rows and the live count.
 * - The value round-trips through one URL parameter.
 * - The sheet tells a server-counted list its draft; a one-value group's chip
 *   turns off again on a second tap.
 * - F1: the stuck toolbar's 6 / 8 padding is paid back by margins, so the
 *   rows under it never move when the glass comes in.
 * - QA 8: the 6 above is there at rest too, so the field keeps its offset
 *   from the toolbar's edge and does not drop when the toolbar pins.
 * - F9: a person in a row is a 36px initials circle upright on a phone.
 * - F10: list rows carry no chevron upright on a phone.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, act, fireEvent, render, renderHook, screen } from '@testing-library/react'
import { resetViewport, setLandscapePhone, setPhone } from '../../../../../../test-utils/phone'
import { i18n, initI18n } from '@edforge/i18n'
import {
  FilterSheet,
  GroupedList,
  ListToolbar,
  ListRow,
  MobileCardRow,
  MobilePageFrame,
  RowInitials,
  decodeFilters,
  encodeFilters,
  filterSections,
  offeredFilters,
  sameFilters,
  useListFilters,
  type FilterGroup,
  type FilterValue,
} from '..'
import { shellScroll } from '../../../hooks/useShellScroll'

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})
beforeEach(() => setPhone())
afterEach(() => {
  resetViewport()
  vi.restoreAllMocks()
})

interface Kid {
  name: string
  cls: string
  absent: boolean
  fee: boolean
}
const KIDS: Kid[] = [
  { name: 'Asha K.', cls: '7B', absent: false, fee: false },
  { name: 'Bibek T.', cls: '7B', absent: true, fee: false },
  { name: 'Chandra M.', cls: '7A', absent: false, fee: true },
  { name: 'Dipa S.', cls: '7A', absent: true, fee: true },
]
const GROUPS: FilterGroup<Kid>[] = [
  { id: 'class', label: 'Class', options: [{ value: '7B', label: 'Grade 7 B' }, { value: '7A', label: 'Grade 7 A' }], match: (k, o) => k.cls === o },
  {
    id: 'status',
    label: 'Status',
    options: [{ value: 'absent', label: 'Absent today' }, { value: 'fee', label: 'Fee overdue' }],
    match: (k, o) => (o === 'absent' ? k.absent : k.fee),
  },
  { id: 'empty', label: 'Nothing to pick', options: [], match: () => true },
]

describe('filter groups and the URL', () => {
  it('round-trips a value through one URL parameter, and drops what does not parse', () => {
    const value = { class: ['7B', '7 A,x'], status: 'absent' }
    const raw = encodeFilters(value)
    expect(raw).toBe('class:7B,7%20A%2Cx;status:absent')
    expect(decodeFilters(raw)).toEqual({ class: ['7B', '7 A,x'], status: ['absent'] })
    expect(encodeFilters({ class: [] })).toBeUndefined()
    expect(decodeFilters(42)).toEqual({})
    expect(decodeFilters('nocolon;:x;class:%E0%A4')).toEqual({})
    expect(sameFilters({ a: ['2', '1'], b: [] }, { a: ['1', '2'] })).toBe(true)
    expect(sameFilters({ a: '1' }, { a: ['1'] })).toBe(true)
    expect(sameFilters({ a: '1' }, {})).toBe(false)
  })

  it('offers only groups with options, and keeps only offered options, so no filter hides without a chip', () => {
    const sections = filterSections(GROUPS)
    expect(sections.map((s) => s.id)).toEqual(['class', 'status'])
    expect(offeredFilters({ class: ['7B', '12Z'], status: ['gone'], empty: ['x'] }, sections)).toEqual({ class: ['7B'] })
    const single = filterSections([{ ...GROUPS[0], type: 'single' as const }])
    expect(offeredFilters({ class: ['7A', '7B'] }, single)).toEqual({ class: '7A' })
  })

  it('useListFilters: chips in sheet order, OR within a group, AND across, a chip removes its option', () => {
    const onChange = vi.fn()
    const { result, rerender } = renderHook(({ value }: { value: FilterValue }) => useListFilters(GROUPS, value, onChange), {
      initialProps: { value: { status: ['fee', 'absent'], class: ['12Z'] } },
    })
    expect(result.current.chips.map((c) => c.label)).toEqual(['Absent today', 'Fee overdue'])
    expect(result.current.on).toBe(true)
    // OR within Status: absent or fee.
    expect(result.current.filter(KIDS).map((k) => k.name)).toEqual(['Bibek T.', 'Chandra M.', 'Dipa S.'])
    // AND across: 7 B and (absent or fee).
    expect(result.current.filter(KIDS, { class: ['7B'], status: ['absent', 'fee'] }).map((k) => k.name)).toEqual(['Bibek T.'])
    act(() => result.current.remove('status:fee'))
    expect(onChange).toHaveBeenLastCalledWith({ status: ['absent'] })
    act(() => result.current.apply({ class: ['7A', 'nope'] }))
    expect(onChange).toHaveBeenLastCalledWith({ class: ['7A'] })
    rerender({ value: {} })
    expect(result.current.on).toBe(false)
    expect(result.current.filter(KIDS)).toHaveLength(4)
  })

  it('a search that narrows an applied option out of its group keeps the option, its chip and its filter', () => {
    const onChange = vi.fn()
    const classOnly = (options: FilterGroup<Kid>['options']) => [{ ...GROUPS[0], options }]
    const { result, rerender } = renderHook(({ groups, value }: { groups: FilterGroup<Kid>[]; value: FilterValue }) => useListFilters(groups, value, onChange), {
      initialProps: { groups: classOnly(GROUPS[0].options), value: { class: ['7A'] } as FilterValue },
    })
    expect(result.current.chips.map((c) => c.label)).toEqual(['Grade 7 A'])
    // The search leaves only 7 B rows, so the list offers no Class options at all.
    rerender({ groups: classOnly([]), value: { class: ['7A'] } })
    expect(result.current.value).toEqual({ class: ['7A'] })
    expect(result.current.chips.map((c) => c.label)).toEqual(['Grade 7 A'])
    expect(result.current.filter(KIDS.filter((k) => k.cls === '7B'))).toEqual([])
    // An option the list never offered (a stale link) is still dropped.
    rerender({ groups: classOnly([]), value: { class: ['12Z'] } })
    expect(result.current.on).toBe(false)
  })
})

describe('FilterSheet for a server-counted list', () => {
  it('tells the list its draft while open, and says Apply until the count comes back', async () => {
    const onDraftChange = vi.fn()
    const sections = filterSections(GROUPS)
    const { rerender } = render(
      <FilterSheet open onClose={vi.fn()} sections={sections} value={{}} onApply={vi.fn()} resultCount={() => undefined} onDraftChange={onDraftChange} />,
    )
    expect(onDraftChange).toHaveBeenLastCalledWith({})
    fireEvent.click(screen.getByRole('checkbox', { name: 'Absent today' }))
    expect(onDraftChange).toHaveBeenLastCalledWith({ status: ['absent'] })
    expect(screen.getByRole('button', { name: 'Apply' })).toBeInTheDocument()
    rerender(<FilterSheet open onClose={vi.fn()} sections={sections} value={{}} onApply={vi.fn()} resultCount={() => 1} onDraftChange={onDraftChange} />)
    expect(screen.getByRole('button', { name: 'Show 1 result' })).toBeInTheDocument()
    await act(async () => {})
  })

  it('turns a one-value group’s chip off on a second tap', async () => {
    const onApply = vi.fn()
    render(<FilterSheet open onClose={vi.fn()} sections={filterSections([{ ...GROUPS[0], type: 'single' }])} value={{}} onApply={onApply} />)
    const b = screen.getByRole('radio', { name: 'Grade 7 B' })
    fireEvent.click(b)
    expect(b).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(screen.getByRole('radio', { name: 'Grade 7 A' }))
    expect(b).toHaveAttribute('aria-checked', 'false')
    fireEvent.click(screen.getByRole('radio', { name: 'Grade 7 A' }))
    expect(screen.getByRole('radio', { name: 'Grade 7 A' })).toHaveAttribute('aria-checked', 'false')
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(onApply).toHaveBeenCalledWith({})
    await act(async () => {})
  })
})

describe('the sticky toolbar never moves the rows (F1, QA 8)', () => {
  it('keeps the same spacing at rest and pinned: 6 above paid back by the margin, so the field and the rows stay put', () => {
    const { container } = render(
      <main id="main-content" style={{ overflowY: 'auto' }}>
        <MobilePageFrame title="Students" accessory={<span>toolbar</span>}>
          <p>list</p>
        </MobilePageFrame>
      </main>,
    )
    const toolbar = container.querySelector('[data-accessory]') as HTMLElement
    expect(toolbar).toHaveClass('sticky', '-mt-1.5', 'pt-1.5', 'pb-1')
    const rest = toolbar.className
    act(() => {
      const pane = document.getElementById('main-content')!
      pane.scrollTop = 200
      pane.dispatchEvent(new Event('scroll'))
      shellScroll.flush()
    })
    expect(toolbar.className).toBe(rest)
  })
})

describe('rows (F9, F10)', () => {
  it('draws a person as a 40px circle with 14px initials on every device', () => {
    render(
      <GroupedList aria-label="Students">
        <ListRow title="Bibek T." subtitle="Roll 2" initials="Bibek T." />
        <ListRow title="asha" initials="  asha  " />
        <ListRow title="No name" initials="" />
      </GroupedList>,
    )
    // Initials are drawn as CSS content (WCAG 2.5.3, S14-02), read from data-initials.
    const initials = (s: string) => document.querySelector(`[data-initials="${s}"]`) as HTMLElement
    expect(initials('A')).toBeInTheDocument()
    expect(initials('?')).toBeInTheDocument()
    // A row's subtitle is 13 in tertiary ink upright, as on the boards.
    expect(screen.getByText('Roll 2')).toHaveClass('phone:text-phone-footnote', 'phone:text-[rgb(var(--text-tertiary))]')
    const circle = initials('BT').closest('[data-avatar]') as HTMLElement
    expect(circle).toHaveAttribute('aria-hidden', 'true')
    expect(circle).toHaveClass('h-10', 'w-10', 'text-sm')
    expect(circle.className).not.toMatch(/phone:(h|w)-9/)
    expect(circle).toHaveClass('rounded-full', 'bg-[rgb(var(--background-tertiary))]')
    expect(circle.querySelector('img')).toBeNull()
  })

  it('a ListRow without `initials` draws no circle (the default is unchanged)', () => {
    render(
      <GroupedList aria-label="Settings">
        <ListRow title="Profile" href="/p" />
      </GroupedList>,
    )
    expect(screen.getByRole('link', { name: 'Profile' }).querySelector('.rounded-full')).toBeNull()
  })

  it('hides the row chevron upright on a phone only', () => {
    render(
      <GroupedList aria-label="Students">
        <MobileCardRow title="Asha K." leading={<RowInitials name="Asha K." />} href="/s/1" />
      </GroupedList>,
    )
    expect(document.querySelector('[data-row-chevron]')).toHaveClass('phone:hidden')
  })
})

describe('counts in Nepali', () => {
  afterEach(async () => {
    cleanup()
    await i18n.changeLanguage('en')
  })

  it('the filter button, its badge and "Show N results" use Nepali digits', async () => {
    await i18n.changeLanguage('ne')
    const sections = filterSections(GROUPS)
    const chips = Array.from({ length: 12 }, (_, i) => ({ id: `class:${i}`, label: `Class ${i}` }))
    render(
      <>
        <ListToolbar listName="students" search="" onSearch={vi.fn()} chips={chips} onRemoveChip={vi.fn()} onOpenFilters={vi.fn()} />
        <FilterSheet open onClose={vi.fn()} sections={sections} value={{}} onApply={vi.fn()} resultCount={42} />
      </>,
    )
    const button = screen.getByRole('button', { name: 'फिल्टर, १२ लागू' })
    expect(button).toHaveTextContent('१२')
    expect(screen.getByRole('button', { name: '४२ नतिजा देखाउनुहोस्' })).toBeInTheDocument()
    await act(async () => {})
  })

  it('a phone on its side uses Nepali digits too', async () => {
    setLandscapePhone()
    await i18n.changeLanguage('ne')
    const chips = Array.from({ length: 12 }, (_, i) => ({ id: `class:${i}`, label: `Class ${i}` }))
    render(
      <>
        <ListToolbar listName="students" search="" onSearch={vi.fn()} chips={chips} onRemoveChip={vi.fn()} onOpenFilters={vi.fn()} />
        <FilterSheet open onClose={vi.fn()} sections={filterSections(GROUPS)} value={{}} onApply={vi.fn()} resultCount={42} />
      </>,
    )
    expect(screen.getByRole('button', { name: 'फिल्टर, १२ लागू' })).toHaveTextContent('१२')
    expect(screen.getByRole('button', { name: '४२ नतिजा देखाउनुहोस्' })).toBeInTheDocument()
    await act(async () => {})
  })
})
