/**
 * The table kit (FS-13): keyboard (DT-4), what a screen reader hears, the
 * bulk bar in the toolbar's place, the count line, the phone's list rows and
 * the cards. The address round trip is in url-state.test.tsx.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { useListSelection } from '../../data-table/list-selection'
import { DataTable } from '../DataTable'
import { useTableUrlState } from '../url-state'
import { useState } from 'react'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { initI18n } from '@edforge/i18n'
import { resetViewport, setDesktop, setPhone, setTablet } from '../../../../../../test-utils/phone'
import { PUPILS, Pupils, address, pupilSheet, ran } from './harness'

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  ran.length = 0
})

afterEach(() => resetViewport())

const grid = () => screen.getByRole('grid', { name: 'Students' })
const rowOf = (name: string) => screen.getByText(name).closest('tr') as HTMLElement
const live = () => screen.getByRole('status')

describe('DataTable: what a screen reader hears', () => {
  it('is a named, multi-selectable grid with a labelled box on every row and on the head', () => {
    render(<Pupils />)
    expect(grid()).toHaveAttribute('aria-multiselectable', 'true')
    expect(grid()).toHaveAttribute('aria-rowcount', String(PUPILS.length + 1))
    expect(screen.getByRole('checkbox', { name: 'Select all 5 shown' })).toBeInTheDocument()
    for (const p of PUPILS) expect(screen.getByRole('checkbox', { name: `Select ${p.name}` })).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Call' })).toBeInTheDocument()
  })

  it('the head box says mixed while some rows are ticked, and rows say they are selected', () => {
    render(<Pupils />)
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Bina Gurung' }))
    const head = screen.getByRole('checkbox', { name: 'Select all 5 shown' })
    expect(head).toHaveAttribute('aria-checked', 'mixed')
    expect((head as HTMLInputElement).indeterminate).toBe(true)
    expect(rowOf('Bina Gurung')).toHaveAttribute('aria-selected', 'true')
    expect(rowOf('Aarav Sharma')).toHaveAttribute('aria-selected', 'false')
  })

  it('a polite live region says "N selected", then "Selection cleared"', async () => {
    render(<Pupils />)
    expect(live()).toHaveAttribute('aria-live', 'polite')
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Aarav Sharma' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Bina Gurung' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Chiran Thapa' }))
    await waitFor(() => expect(live()).toHaveTextContent('3 selected'))
    fireEvent.click(screen.getByRole('button', { name: 'Clear selection' }))
    await waitFor(() => expect(live()).toHaveTextContent('Selection cleared'))
  })

  it('sortable heads are buttons and say their order', () => {
    render(<Pupils />)
    const head = screen.getByRole('columnheader', { name: 'Class' })
    expect(head).toHaveAttribute('aria-sort', 'none')
    fireEvent.click(within(head).getByRole('button', { name: 'Class' }))
    expect(screen.getByRole('columnheader', { name: 'Class' })).toHaveAttribute('aria-sort', 'ascending')
    fireEvent.click(within(screen.getByRole('columnheader', { name: 'Class' })).getByRole('button'))
    expect(screen.getByRole('columnheader', { name: 'Class' })).toHaveAttribute('aria-sort', 'descending')
    expect(screen.getByRole('columnheader', { name: 'Today' })).not.toHaveAttribute('aria-sort')
  })

  it('the open row is current', () => {
    render(<Pupils />)
    fireEvent.click(screen.getByText('Diya Rai'))
    expect(rowOf('Diya Rai')).toHaveAttribute('aria-current', 'true')
  })

  it("the open row's initials circle keeps a ground of its own, so it does not vanish into the row", () => {
    render(<Pupils />)
    expect(rowOf('Diya Rai')).not.toHaveClass('[&_[data-avatar=initials]]:bg-background-secondary')
    fireEvent.click(screen.getByText('Diya Rai'))
    expect(rowOf('Diya Rai')).toHaveClass('bg-background-tertiary', '[&_[data-avatar=initials]]:bg-background-secondary')
  })
})

describe('DataTable: keyboard (DT-4)', () => {
  it('the grid is one tab stop; the rows own controls are out of the tab order', () => {
    render(<Pupils />)
    const rows = within(grid()).getAllByRole('row').slice(1)
    expect(rows.map((r) => r.tabIndex)).toEqual([0, -1, -1, -1, -1])
    for (const box of within(grid()).getAllByRole('checkbox')) expect(box).toHaveAttribute('tabindex', '-1')
    for (const c of within(within(grid()).getAllByRole('row')[0]!).queryAllByRole('button')) expect(c).toHaveAttribute('tabindex', '-1')
    expect(within(rowOf('Bina Gurung')).getByRole('button', { name: 'Call' })).toHaveAttribute('tabindex', '-1')
  })

  it('↑ from the first row reaches the heads; ← → move along them and ↓ comes back', () => {
    render(<Pupils />)
    const first = within(grid()).getAllByRole('row')[1]!
    first.focus()
    fireEvent.keyDown(first, { key: 'ArrowUp' })
    const head = screen.getByRole('checkbox', { name: 'Select all 5 shown' })
    expect(head).toHaveFocus()
    const heads = within(within(grid()).getAllByRole('row')[0]!).queryAllByRole('button')
    if (heads[0]) {
      fireEvent.keyDown(head, { key: 'ArrowRight' })
      expect(heads[0]).toHaveFocus()
      fireEvent.keyDown(heads[0], { key: 'ArrowLeft' })
      expect(head).toHaveFocus()
    }
    fireEvent.keyDown(head, { key: 'ArrowDown' })
    expect(first).toHaveFocus()
  })

  it('↑ ↓ Home End move between rows and carry the tab stop', () => {
    render(<Pupils />)
    const first = rowOf('Aarav Sharma')
    act(() => first.focus())
    fireEvent.keyDown(first, { key: 'ArrowDown' })
    expect(rowOf('Bina Gurung')).toHaveFocus()
    expect(rowOf('Bina Gurung').tabIndex).toBe(0)
    expect(first.tabIndex).toBe(-1)
    fireEvent.keyDown(document.activeElement!, { key: 'End' })
    expect(rowOf('Eshan Karki')).toHaveFocus()
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' })
    expect(rowOf('Eshan Karki')).toHaveFocus()
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowUp' })
    expect(rowOf('Diya Rai')).toHaveFocus()
    fireEvent.keyDown(document.activeElement!, { key: 'Home' })
    expect(first).toHaveFocus()
  })

  it('Space ticks the row; Enter opens it', () => {
    const onOpen = vi.fn()
    render(<Pupils onOpen={onOpen} />)
    const row = rowOf('Chiran Thapa')
    act(() => row.focus())
    fireEvent.keyDown(row, { key: ' ' })
    expect(screen.getByRole('checkbox', { name: 'Select Chiran Thapa' })).toBeChecked()
    fireEvent.keyDown(row, { key: 'Enter' })
    expect(onOpen).toHaveBeenLastCalledWith(PUPILS[2])
  })

  it('→ and ← walk the row controls and back to the row', () => {
    render(<Pupils />)
    const row = rowOf('Bina Gurung')
    act(() => row.focus())
    fireEvent.keyDown(row, { key: 'ArrowRight' })
    const box = screen.getByRole('checkbox', { name: 'Select Bina Gurung' })
    expect(box).toHaveFocus()
    fireEvent.keyDown(box, { key: 'ArrowRight' })
    const call = within(row).getByRole('button', { name: 'Call' })
    expect(call).toHaveFocus()
    fireEvent.keyDown(call, { key: 'ArrowLeft' })
    expect(box).toHaveFocus()
    fireEvent.keyDown(box, { key: 'ArrowLeft' })
    expect(row).toHaveFocus()
  })

  it('⌘A / Ctrl+A ticks every row shown', () => {
    render(<Pupils />)
    const row = rowOf('Aarav Sharma')
    act(() => row.focus())
    fireEvent.keyDown(row, { key: 'a', ctrlKey: true })
    expect(screen.getByRole('checkbox', { name: 'Select all 5 shown' })).toBeChecked()
    expect(screen.getByRole('group', { name: '5 selected' })).toBeInTheDocument()
  })

  it('Esc clears the ticks first, then closes the open row', () => {
    const onOpen = vi.fn()
    render(<Pupils onOpen={onOpen} />)
    const row = rowOf('Diya Rai')
    fireEvent.click(screen.getByText('Diya Rai'))
    act(() => row.focus())
    fireEvent.keyDown(row, { key: ' ' })
    fireEvent.keyDown(row, { key: 'Escape' })
    expect(screen.getByRole('checkbox', { name: 'Select Diya Rai' })).not.toBeChecked()
    expect(onOpen).toHaveBeenCalledTimes(1)
    fireEvent.keyDown(row, { key: 'Escape' })
    expect(onOpen).toHaveBeenLastCalledWith(undefined)
    expect(rowOf('Diya Rai')).not.toHaveAttribute('aria-current')
  })

  it('Shift-click a second box ticks the range', () => {
    render(<Pupils />)
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Bina Gurung' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Diya Rai' }), { shiftKey: true })
    for (const name of ['Bina Gurung', 'Chiran Thapa', 'Diya Rai']) expect(screen.getByRole('checkbox', { name: `Select ${name}` })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Select Aarav Sharma' })).not.toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Select Eshan Karki' })).not.toBeChecked()
  })

  it('a box click ticks without opening; a row click opens; the inline action does not open', () => {
    const onOpen = vi.fn()
    render(<Pupils onOpen={onOpen} />)
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Aarav Sharma' }))
    fireEvent.click(within(rowOf('Bina Gurung')).getByRole('button', { name: 'Call' }))
    expect(onOpen).not.toHaveBeenCalled()
    fireEvent.click(within(rowOf('Bina Gurung')).getByText('Grade 7'))
    expect(onOpen).toHaveBeenCalledWith(PUPILS[1])
  })
})

describe('DataTable: the bulk bar', () => {
  it('takes the toolbar place on the first tick and runs on the ticked rows', () => {
    render(<Pupils />)
    expect(screen.getByRole('searchbox', { name: 'Search Students' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Aarav Sharma' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Eshan Karki' }))
    const bar = screen.getByRole('group', { name: '2 selected' })
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
    fireEvent.click(within(bar).getByRole('button', { name: 'Message 2 guardians' }))
    expect(ran).toEqual([{ action: 'message', ids: ['p1', 'p5'], scope: { all: false, ids: ['p1', 'p5'] } }])
    fireEvent.click(within(bar).getByRole('button', { name: 'Clear selection' }))
    expect(screen.getByRole('searchbox', { name: 'Search Students' })).toBeInTheDocument()
  })

  it('a paged list offers "Select all N" and then names the rows left out', async () => {
    render(<Pupils total={40} />)
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select all 5 shown' }))
    fireEvent.click(screen.getByRole('button', { name: 'Select all 40' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Chiran Thapa' }))
    await waitFor(() => expect(live()).toHaveTextContent('All 40 selected, except 1'))
    fireEvent.click(screen.getByRole('button', { name: /Message 39 guardians/ }))
    expect(ran[0]!.scope).toEqual({ all: true, except: ['p3'] })
  })

  it('a sheet with no bulk actions draws no checkbox column', () => {
    render(<Pupils sheet={{ ...pupilSheet, bulk: undefined }} />)
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0)
    expect(grid()).not.toHaveAttribute('aria-multiselectable')
  })
})

describe('DataTable: toolbar, count line, states', () => {
  it('presets are pressed buttons with counts in a Show group; once narrowed the count is spoken, and All is the way back', () => {
    render(<Pupils counts={{ '': 5, in: 3, absent: 2 }} />)
    const show = screen.getByRole('group', { name: 'Show' })
    expect(within(show).getByRole('button', { name: /All\s*5/ })).toHaveAttribute('aria-pressed', 'true')
    expect(document.querySelector('[data-table-count]')).toBeNull()
    fireEvent.click(within(show).getByRole('button', { name: /Absent\s*2/ }))
    expect(within(show).getByRole('button', { name: /Absent\s*2/ })).toHaveAttribute('aria-pressed', 'true')
    expect(within(grid()).getAllByRole('row')).toHaveLength(3)
    const spoken = document.querySelector('[data-table-count]')
    expect(spoken).toHaveTextContent('2 of 5 students')
    expect(spoken).toHaveClass('sr-only')
    expect(spoken).toHaveAttribute('aria-live', 'polite')
    expect(screen.queryByRole('button', { name: 'Show all' })).toBeNull()
    fireEvent.click(within(show).getByRole('button', { name: /All\s*5/ }))
    expect(within(grid()).getAllByRole('row')).toHaveLength(6)
    expect(address.search).toEqual({})
  })

  it('"All" can come last, and quiet presets sit after the divider (Finance: Drafts, Voided)', () => {
    const sheet = { ...pupilSheet, presets: { ...pupilSheet.presets!, allAt: 'last' as const, after: [{ value: 'draft', label: 'Drafts' }, { value: 'void', label: 'Voided' }] } }
    render(<Pupils sheet={sheet} counts={{ '': 5, in: 3, absent: 2, draft: 1, void: 0 }} />)
    const show = screen.getByRole('group', { name: 'Show' })
    const names = within(show).getAllByRole('button').map((b) => b.textContent?.replace(/\s+/g, ' ').trim())
    expect(names).toEqual(['In3', 'Absent2', 'All5', 'Drafts1'])
    const divider = show.querySelector('[aria-hidden="true"].bg-separator')
    expect(divider?.nextElementSibling).toHaveTextContent('Drafts')
    fireEvent.click(within(show).getByRole('button', { name: /Drafts/ }))
    expect(address.search).toEqual({ status: 'draft' })
  })

  it('draws no divider when the preset after it has stepped out', () => {
    render(<Pupils counts={{ '': 5, in: 5, absent: 0 }} />)
    expect(screen.getByRole('group', { name: 'Show' }).querySelector('[aria-hidden="true"].bg-separator')).toBeNull()
  })

  it('the header is quiet on iPad and desktop (DT-6): an empty preset steps out, counts read in the word\'s weight', () => {
    render(<Pupils counts={{ '': 5, in: 5, absent: 0 }} />)
    const show = screen.getByRole('group', { name: 'Show' })
    expect(within(show).queryByRole('button', { name: /Absent/ })).toBeNull()
    const count = within(show).getByRole('button', { name: /In\s*5/ }).querySelector('b')!
    expect(count).toHaveClass('font-medium', 'text-current')
    expect(within(show).getByRole('button', { name: /All\s*5/ }).querySelector('b')).toHaveClass('font-semibold', 'text-tint-ink')
  })

  it('a chosen preset stays even when it has nothing in it', () => {
    render(<Pupils initial={{ status: 'absent' }} counts={{ '': 5, in: 5, absent: 0 }} />)
    expect(within(screen.getByRole('group', { name: 'Show' })).getByRole('button', { name: /Absent\s*0/ })).toHaveAttribute('aria-pressed', 'true')
  })

  it.each([
    [6, ['Student', 'Class', 'Today', 'Call']],
    [20, ['Student', 'Call']],
  ])('beside a pane, a grid %ipx too wide keeps or folds its columns', (over, heads) => {
    const scroll = vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockReturnValue(600 + over)
    const client = vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(600)
    render(<Pupils beside />)
    const shown = within(within(grid()).getAllByRole('row')[0]!).getAllByRole('columnheader')
    expect(shown.map((h) => h.textContent).filter(Boolean)).toEqual(heads)
    scroll.mockRestore()
    client.mockRestore()
  })

  it('the besideHidden column steps out while a pane sits beside the grid', () => {
    render(<Pupils beside />)
    expect(screen.queryByRole('columnheader', { name: 'Guardian' })).not.toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Class' })).toBeInTheDocument()
  })

  it('a wideOnly column shows from 1180px with nothing beside', () => {
    const [grade, ...rest] = pupilSheet.columns
    const sheet = { ...pupilSheet, columns: [grade, { id: 'notes', label: 'Notes', cell: () => '', wideOnly: true as const }, ...rest] }
    setDesktop({ width: 1179 })
    const { unmount } = render(<Pupils sheet={sheet as typeof pupilSheet} />)
    expect(screen.queryByRole('columnheader', { name: 'Notes' })).not.toBeInTheDocument()
    unmount()
    setTablet({ width: 1180, height: 820 })
    const ipad = render(<Pupils sheet={sheet as typeof pupilSheet} />)
    expect(screen.getByRole('columnheader', { name: 'Notes' })).toBeInTheDocument()
    ipad.unmount()
    setDesktop({ width: 1440 })
    const again = render(<Pupils sheet={sheet as typeof pupilSheet} />)
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent?.trim())).toEqual(expect.arrayContaining(['Class', 'Notes', 'Today']))
    const heads = screen.getAllByRole('columnheader').map((h) => h.textContent?.trim() ?? '')
    expect(heads.findIndex((h) => h.startsWith('Notes'))).toBe(heads.findIndex((h) => h.startsWith('Class')) + 1)
    again.unmount()
    render(<Pupils sheet={sheet as typeof pupilSheet} beside />)
    expect(screen.queryByRole('columnheader', { name: 'Notes' })).not.toBeInTheDocument()
  })

  it('a wideOnly column waits for a grid wide enough, not only a wide window', () => {
    const [grade, ...rest] = pupilSheet.columns
    const sheet = { ...pupilSheet, columns: [grade, { id: 'notes', label: 'Notes', cell: () => '', wideOnly: true as const }, ...rest] }
    const width = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get')
    setDesktop({ width: 1366 })
    width.mockReturnValue(940)
    const laptop = render(<Pupils sheet={sheet as typeof pupilSheet} />)
    expect(screen.queryByRole('columnheader', { name: 'Notes' })).not.toBeInTheDocument()
    laptop.unmount()
    width.mockReturnValue(1132)
    render(<Pupils sheet={sheet as typeof pupilSheet} />)
    expect(screen.getByRole('columnheader', { name: 'Notes' })).toBeInTheDocument()
    width.mockRestore()
  })

  it('an iPad drops the besideHidden column too', () => {
    setTablet()
    render(<Pupils />)
    expect(screen.queryByRole('columnheader', { name: 'Guardian' })).not.toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Today' })).toBeInTheDocument()
  })

  it('a state keeps the toolbar and shows the state in place of the grid', () => {
    render(<Pupils state="error" onRetry={() => {}} />)
    expect(screen.getByRole('searchbox', { name: 'Search Students' })).toBeInTheDocument()
    expect(screen.queryByRole('grid')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument()
  })

  it('row groups are row-group heads in the grid', () => {
    render(<Pupils groups={[{ at: 0, label: 'Grade 6', sub: '3 students' }, { at: 3, label: 'Grade 7' }]} />)
    const head = screen.getByText('Grade 6', { selector: 'th' })
    expect(head).toHaveAttribute('scope', 'rowgroup')
    // The design gives every group after the first more room above its name.
    expect(head).toHaveClass('pt-2.5')
    expect(screen.getByText('Grade 7', { selector: 'th' })).toHaveClass('pt-4')
  })
})

describe('DataTable: cards and phone', () => {
  it('cards are a named list; each card opens by its name and ticks by its own box', () => {
    const onOpen = vi.fn()
    render(<Pupils view="cards" onOpen={onOpen} />)
    const list = screen.getByRole('list', { name: 'Students' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(5)
    fireEvent.click(within(list).getByRole('button', { name: 'Diya Rai' }))
    expect(onOpen).toHaveBeenCalledWith(PUPILS[3])
    fireEvent.click(within(list).getByRole('checkbox', { name: 'Select Bina Gurung' }))
    expect(screen.getByRole('group', { name: '1 selected' })).toBeInTheDocument()
  })

  it('a phone gets list rows with three fields: no grid, no boxes, no view switch', () => {
    setPhone()
    const onOpen = vi.fn()
    render(<Pupils onOpen={onOpen} />)
    expect(screen.queryByRole('grid')).not.toBeInTheDocument()
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0)
    expect(screen.queryByRole('radiogroup', { name: 'View' })).not.toBeInTheDocument()
    const list = screen.getByRole('list', { name: 'Students' })
    const first = within(list).getAllByRole('button')[0]!
    expect(first).toHaveTextContent('Aarav Sharma')
    expect(first).toHaveTextContent('Grade 6')
    expect(first).toHaveTextContent('In')
    expect(first).not.toHaveTextContent('Ramesh Sharma')
    fireEvent.click(first)
    expect(onOpen).toHaveBeenCalledWith(PUPILS[0])
  })

  it('a phone row with an address is a link: a tap opens it in the app, a new-tab click is left to the browser', () => {
    setPhone()
    const onOpen = vi.fn()
    render(<Pupils sheet={{ ...pupilSheet, phone: { ...pupilSheet.phone, href: (p) => `/pupils/${p.id}` } }} onOpen={onOpen} />)
    const row = screen.getByRole('link', { name: /Bina Gurung/ })
    expect(row.getAttribute('href')).toMatch(/^\/pupils\//)
    expect(fireEvent.click(row)).toBe(false)
    expect(onOpen).toHaveBeenCalledTimes(1)
    expect(fireEvent.click(row, { metaKey: true })).toBe(true)
    expect(onOpen).toHaveBeenCalledTimes(1)
  })

  it('the tap after a press and hold is not swallowed', () => {
    setPhone()
    vi.useFakeTimers()
    function Held() {
      const [selecting, setSelecting] = useState(false)
      const url = useTableUrlState({}, () => {}, pupilSheet)
      const selection = useListSelection({ pageIds: PUPILS.map((p) => p.id), resetKey: '', phone: true })
      return <DataTable sheet={pupilSheet} rows={PUPILS} url={url} total={PUPILS.length} selection={selection} selecting={selecting} onSelecting={setSelecting} searchDebounceMs={0} />
    }
    render(<Held />)
    // The hold ticks its row; no click follows, as when the row has redrawn under the finger.
    fireEvent.pointerDown(screen.getByRole('button', { name: /Bina Gurung/ }))
    act(() => vi.advanceTimersByTime(500))
    expect(screen.getByRole('checkbox', { name: /Bina Gurung/ })).toHaveAttribute('aria-checked', 'true')
    const other = screen.getByRole('checkbox', { name: /Chiran Thapa/ })
    fireEvent.pointerDown(other)
    fireEvent.click(other)
    expect(other).toHaveAttribute('aria-checked', 'true')
    vi.useRealTimers()
  })

  it('a phone shows one Show button that says what the list shows, and its search', () => {
    setPhone()
    render(<Pupils counts={{ '': 5, in: 3, absent: 2 }} />)
    const line = screen.getByRole('toolbar', { name: 'Students' })
    const show = within(line).getByRole('button', { name: 'Show: All, 5. Change' })
    expect(show.textContent).toBe('All 5')
    expect(within(line).getByRole('searchbox')).toBeInTheDocument()
    expect(within(line).queryByRole('button', { name: /Class/ })).toBeNull()
  })

  it('the Show sheet applies a choice at once and its foot says what will show', async () => {
    setPhone()
    render(<Pupils counts={{ '': 5, in: 3, absent: 2 }} />)
    fireEvent.click(screen.getByRole('button', { name: /^Show: / }))
    const dialog = await screen.findByRole('dialog', { name: 'Show' })
    const all = within(within(dialog).getByRole('radiogroup', { name: 'Show which students' })).getByRole('radio', { name: /All/, checked: true })
    await waitFor(() => expect(document.activeElement).toBe(all))
    expect(within(dialog).getByRole('button', { name: 'Done' })).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('radio', { name: /Absent/ }))
    expect(address.search).toEqual({ status: 'absent' })
    expect(within(dialog).getByRole('button', { name: 'Show 2 students' })).toBeInTheDocument()
    expect(dialog.querySelector('p[aria-live]')?.textContent).toBe('Absent, 2 of 5')
    fireEvent.click(within(dialog).getByRole('radio', { name: 'Grade 7' }))
    expect(address.search).toEqual({ status: 'absent', grade: '7' })
    expect(within(dialog).getByRole('button', { name: /^Show these students$|^Nothing matches$/ })).toBeInTheDocument()
  })

  it('Escape closes the sheet and focus returns to Show; the clear button shows everything again', async () => {
    setPhone()
    render(<Pupils counts={{ '': 5, in: 3, absent: 2 }} initial={{ status: 'in' }} />)
    const show = screen.getByRole('button', { name: 'Show: In, 3 of 5. Change' })
    fireEvent.click(show)
    const dialog = await screen.findByRole('dialog', { name: 'Show' })
    fireEvent.keyDown(dialog, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: /^Show: / })))
    fireEvent.click(screen.getByRole('button', { name: 'Show all 5 students' }))
    expect(address.search).toEqual({})
    expect(screen.getByRole('button', { name: 'Show: All, 5. Change' })).toBeInTheDocument()
  })

  it('a waiting preset puts a dot on Show and says so', () => {
    setPhone()
    const sheet = { ...pupilSheet, presets: { ...pupilSheet.presets!, waiting: ['absent'] } }
    render(<Pupils sheet={sheet} counts={{ '': 5, in: 3, absent: 2 }} />)
    expect(screen.getByRole('button', { name: 'Show: All, 5. Absent 2. Change' })).toBeInTheDocument()
  })
})

describe('DataTable: faint text on a selected or open row', () => {
  const SECONDARY = '[--text-tertiary:var(--text-secondary)]'
  const cardOf = (name: string) => screen.getByRole('button', { name }).closest('[role="listitem"]') as HTMLElement

  it('takes the secondary colour on a selected or open table row, and nowhere else', () => {
    render(<Pupils />)
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Bina Gurung' }))
    fireEvent.click(screen.getByText('Diya Rai'))
    expect(rowOf('Bina Gurung')).toHaveClass(SECONDARY)
    expect(rowOf('Diya Rai')).toHaveClass(SECONDARY)
    expect(rowOf('Aarav Sharma')).not.toHaveClass(SECONDARY)
  })

  it('does the same on a card', () => {
    render(<Pupils view="cards" />)
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Bina Gurung' }))
    fireEvent.click(screen.getByRole('button', { name: 'Diya Rai' }))
    expect(cardOf('Bina Gurung')).toHaveClass(SECONDARY)
    expect(cardOf('Diya Rai')).toHaveClass(SECONDARY)
    expect(cardOf('Aarav Sharma')).not.toHaveClass(SECONDARY)
  })

  it('does the same on a selected phone row', () => {
    setPhone()
    function Picked() {
      const url = useTableUrlState({}, () => {}, pupilSheet)
      const selection = useListSelection({ pageIds: PUPILS.map((p) => p.id), resetKey: '', phone: true })
      return <DataTable sheet={pupilSheet} rows={PUPILS} url={url} total={PUPILS.length} selection={selection} selecting onSelecting={() => {}} searchDebounceMs={0} />
    }
    render(<Picked />)
    fireEvent.click(screen.getByRole('checkbox', { name: /Bina Gurung/ }))
    expect(screen.getByRole('checkbox', { name: /Bina Gurung/ })).toHaveClass(SECONDARY)
    expect(screen.getByRole('checkbox', { name: /Aarav Sharma/ })).not.toHaveClass(SECONDARY)
  })
})

describe('a state under the column head', () => {
  const empty = (headOnState?: boolean) => <Pupils state="empty" stateView={<p>Nobody this morning</p>} headOnState={headOnState} />

  it('keeps the head only where asked', () => {
    setDesktop()
    const first = render(empty())
    expect(screen.queryByRole('columnheader')).not.toBeInTheDocument()
    first.unmount()
    render(empty(true))
    expect(screen.getAllByRole('columnheader').length).toBeGreaterThan(1)
    expect(screen.getByText('Nobody this morning')).toBeInTheDocument()
  })

  it('has no head to keep on a phone', () => {
    setPhone()
    render(empty(true))
    expect(screen.queryByRole('columnheader')).not.toBeInTheDocument()
  })
})
