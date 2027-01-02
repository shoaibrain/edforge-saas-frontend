/**
 * FS-14: the quick look beside the grid (Esc and × close it and focus goes
 * back to the row, ↑ ↓ carry it through the rows), the record pane, the
 * List/Cards choice kept per list on the device, and the phone's selection
 * mode (Select or a long press; Done plus the likely action in the dock).
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { initI18n } from '@edforge/i18n'
import { getPageActions, getPhoneChrome } from '@edforge/config/phone-chrome'
import { resetViewport, setDesktop, setPhone } from '../../../../../../test-utils/phone'
import { useListSelection } from '../../data-table/list-selection'
import { QuickLookCard, RecordHead, RecordList, RecordListItem, RecordPane, RecordSection, TableBeside } from '../Beside'
import { DataTable } from '../DataTable'
import { useTableUrlState } from '../url-state'
import { useTableView } from '../view-memory'
import { PUPILS, Pupils, pupilSheet, ran, type Pupil } from './harness'

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  ran.length = 0
  window.localStorage.clear()
})

afterEach(() => resetViewport())

function WithQuickLook({ kind = 'quick' as 'quick' | 'pane' }) {
  const [openId, setOpenId] = useState<string>()
  const [search, setSearch] = useState<Record<string, unknown>>({})
  const url = useTableUrlState(search, (n) => setSearch((s) => ({ ...s, ...n })), pupilSheet)
  const selection = useListSelection({ pageIds: PUPILS.map((p) => p.id) })
  const open = PUPILS.find((p) => p.id === openId)
  const close = () => {
    const id = openId
    setOpenId(undefined)
    if (id) document.querySelector<HTMLElement>(`[data-row-id="${id}"]`)?.focus()
  }
  return (
    <TableBeside
      kind={kind}
      side={
        open ? (
          kind === 'quick' ? (
            <QuickLookCard recordId={open.id} title={open.name} sub={`Grade ${open.grade}`} onClose={close} record={{ label: 'Open profile', onOpen: () => undefined }}>
              <p>{open.guardian}</p>
            </QuickLookCard>
          ) : (
            <RecordPane label={`${open.name}’s record`}>
              <RecordSection title="Family">{open.guardian}</RecordSection>
            </RecordPane>
          )
        ) : undefined
      }
    >
      <DataTable sheet={pupilSheet} rows={PUPILS} url={url} selection={selection} openId={openId} onOpen={(p) => (p ? setOpenId(p.id === openId ? undefined : p.id) : close())} searchDebounceMs={0} />
    </TableBeside>
  )
}

const rowOf = (name: string) => screen.getAllByText(name).map((n) => n.closest('tr')).find(Boolean) as HTMLElement

describe('Quick look beside the grid', () => {
  beforeEach(() => setDesktop())

  it('a row click opens a named card beside the grid with the way to the record; Guardian steps out', () => {
    render(<WithQuickLook />)
    expect(screen.getByRole('columnheader', { name: 'Guardian' })).toBeInTheDocument()
    fireEvent.click(rowOf('Bina Gurung'))
    const card = screen.getByRole('complementary', { name: 'Quick look' })
    expect(card).toHaveTextContent('Maya Gurung')
    expect(screen.getByRole('button', { name: 'Open profile' })).toBeInTheDocument()
    expect(screen.queryByRole('columnheader', { name: 'Guardian' })).toBeNull()
    expect(rowOf('Bina Gurung')).toHaveAttribute('aria-current', 'true')
  })

  it('snug cells beside the card leave the tick column its own padding', () => {
    const { container } = render(
      <TableBeside kind="quick" snug side={<p>card</p>}>
        <table>
          <tbody>
            <tr>
              <td data-tick="">tick</td>
              <td>name</td>
            </tr>
          </tbody>
        </table>
      </TableBeside>,
    )
    expect(container.querySelector('[data-table-beside]')!.className).toContain('[&_:is(td,th):not([data-tick])]:px-2')
  })

  it('× closes it and hands focus back to the row', () => {
    render(<WithQuickLook />)
    fireEvent.click(rowOf('Bina Gurung'))
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('complementary', { name: 'Quick look' })).toBeNull()
    expect(document.activeElement).toBe(rowOf('Bina Gurung'))
  })

  it('Esc closes it from inside the card', () => {
    render(<WithQuickLook />)
    fireEvent.click(rowOf('Bina Gurung'))
    screen.getByRole('button', { name: 'Open profile' }).focus()
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    expect(screen.queryByRole('complementary', { name: 'Quick look' })).toBeNull()
  })

  it('↑ ↓ on the grid carry the open card through the rows', () => {
    render(<WithQuickLook />)
    fireEvent.click(rowOf('Bina Gurung'))
    act(() => rowOf('Bina Gurung').focus())
    fireEvent.keyDown(rowOf('Bina Gurung'), { key: 'ArrowDown' })
    expect(screen.getByRole('complementary', { name: 'Quick look' })).toHaveTextContent('Chiran Thapa')
    fireEvent.keyDown(rowOf('Chiran Thapa'), { key: 'ArrowUp' })
    expect(screen.getByRole('complementary', { name: 'Quick look' })).toHaveTextContent('Bina Gurung')
  })

  it('the record pane is a named section beside the grid', () => {
    render(<WithQuickLook kind="pane" />)
    fireEvent.click(rowOf('Diya Rai'))
    expect(screen.getByRole('region', { name: 'Diya Rai’s record' })).toHaveTextContent('Sita Rai')
  })

  it('record parts sit one heading level under the name: h2 then h3 beside a list, h1 then h2 as a phone page', () => {
    const record = () => (
      <RecordPane label="Diya Rai’s record">
        <RecordHead name="Diya Rai" sub="Grade 8 A" />
        <RecordSection title="Family">Sita Rai</RecordSection>
      </RecordPane>
    )
    setDesktop()
    const { unmount } = render(record())
    expect(screen.getByRole('heading', { level: 2, name: 'Diya Rai' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: 'Family' })).toBeInTheDocument()
    unmount()
    setPhone()
    render(record())
    expect(screen.getByRole('heading', { level: 1, name: 'Diya Rai' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Family' })).toBeInTheDocument()
  })

  it('a phone record list is an inset card that reaches 8 past the text on each side', () => {
    setPhone()
    render(
      <RecordList>
        <RecordListItem title="Sita Rai, mother" sub="Mobile •• 412" href="/people/sita" />
      </RecordList>,
    )
    expect(screen.getByRole('list')).toHaveClass('-mx-2', 'rounded-xl', 'bg-background-secondary')
    expect(screen.getByRole('link', { name: /Sita Rai, mother/ })).toHaveClass('px-4')
  })
})

describe('List or Cards, kept per list on this device', () => {
  function View({ list, address }: { list: string; address?: 'list' | 'cards' }) {
    const [view, set] = useTableView(list, address)
    return (
      <button type="button" onClick={() => set(view === 'list' ? 'cards' : 'list')}>
        {view}
      </button>
    )
  }

  it('opens as List, remembers Cards for that list only, and the address wins', () => {
    const { unmount } = render(
      <>
        <View list="a" />
        <View list="b" />
      </>,
    )
    const [a, b] = screen.getAllByRole('button')
    expect(a).toHaveTextContent('list')
    fireEvent.click(a!)
    expect(a).toHaveTextContent('cards')
    expect(b).toHaveTextContent('list')
    unmount()
    render(<View list="a" />)
    expect(screen.getByRole('button')).toHaveTextContent('cards')

    render(<View list="a" address="list" />)
    expect(screen.getAllByRole('button').at(-1)).toHaveTextContent('list')
  })
})

describe('Phone: selection mode (DT-4)', () => {
  beforeEach(() => setPhone())

  function PhonePupils() {
    const [selecting, setSelecting] = useState(false)
    const [search, setSearch] = useState<Record<string, unknown>>({})
    const url = useTableUrlState(search, (n) => setSearch((s) => ({ ...s, ...n })), pupilSheet)
    const selection = useListSelection({ pageIds: PUPILS.map((p) => p.id), total: PUPILS.length, phone: selecting })
    const [opened, setOpened] = useState<Pupil>()
    return (
      <>
        {!selecting && (
          <button type="button" onClick={() => setSelecting(true)}>
            Select
          </button>
        )}
        <DataTable sheet={pupilSheet} rows={PUPILS} url={url} total={PUPILS.length} selection={selection} selecting={selecting} onSelecting={setSelecting} onOpen={setOpened} searchDebounceMs={0} />
        <p data-testid="opened">{opened?.name ?? ''}</p>
      </>
    )
  }

  it('a phone with no selection mode wired keeps no selection, and a long press does nothing', () => {
    vi.useFakeTimers()
    try {
      render(<Pupils />)
      fireEvent.pointerDown(screen.getByRole('button', { name: /Bina Gurung/ }))
      act(() => vi.advanceTimersByTime(520))
      expect(screen.queryByRole('checkbox')).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it('a phone shows no quick look: the card waits for a wider screen', () => {
    render(<WithQuickLook />)
    fireEvent.click(screen.getByRole('button', { name: /Bina Gurung/ }))
    expect(screen.queryByRole('complementary', { name: 'Quick look' })).toBeNull()
  })

  it('Select enters the mode: rows tick on tap, the bar counts them, the dock shows Done and the action', () => {
    render(<PhonePupils />)
    fireEvent.click(screen.getByRole('button', { name: 'Select' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Bina Gurung' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Diya Rai' }))
    expect(screen.getByRole('checkbox', { name: 'Select Bina Gurung' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByTestId('opened')).toHaveTextContent('')
    const chrome = getPhoneChrome()
    expect(chrome?.title).toBe('2 selected')
    // A root screen keeps its own kind: its bar and you stay.
    expect(chrome?.chrome).toBe('root')
    expect(chrome?.back?.label).toBe('Done')
    expect(chrome?.primaryAction?.label).toBe('Message 2 guardians')
    act(() => chrome!.primaryAction!.onPress())
    expect(ran.at(-1)?.ids).toEqual(['p2', 'p4'])
  })

  it('Select all N, then Deselect all; Done leaves the mode and the dock goes back', () => {
    render(<PhonePupils />)
    fireEvent.click(screen.getByRole('button', { name: 'Select' }))
    // The top bar's action: Select all, then Deselect all.
    expect(getPageActions()?.actions.map((a) => a.label)).toEqual(['Select all 5'])
    act(() => getPageActions()!.actions[0].onPress())
    expect(getPhoneChrome()?.title).toBe('5 selected')
    expect(getPageActions()?.actions.map((a) => a.label)).toEqual(['Deselect all'])
    act(() => getPageActions()!.actions[0].onPress())
    expect(getPhoneChrome()?.title).toBe('0 selected')
    act(() => getPhoneChrome()!.back!.onPress())
    expect(getPhoneChrome()).toBeNull()
    expect(getPageActions()).toBeNull()
    expect(screen.getByRole('button', { name: 'Select' })).toBeInTheDocument()
  })

  it('a long press enters the mode with that row ticked; a tap still opens the record', () => {
    vi.useFakeTimers()
    try {
      render(<PhonePupils />)
      const row = screen.getByRole('button', { name: /Eshan Karki/ })
      fireEvent.click(row)
      expect(screen.getByTestId('opened')).toHaveTextContent('Eshan Karki')
      fireEvent.pointerDown(screen.getByRole('button', { name: /Chiran Thapa/ }))
      act(() => vi.advanceTimersByTime(520))
      expect(screen.getByRole('checkbox', { name: 'Select Chiran Thapa' })).toHaveAttribute('aria-checked', 'true')
      expect(getPhoneChrome()?.title).toBe('1 selected')
    } finally {
      vi.useRealTimers()
    }
  })
})
