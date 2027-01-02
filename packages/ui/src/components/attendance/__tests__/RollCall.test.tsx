import userEvent from '@testing-library/user-event'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, act, fireEvent, render, screen, within } from '@testing-library/react'
import { useState } from 'react'
import { initI18n } from '@edforge/i18n'
import { RollCall, type RollCallProps } from '../RollCall'
import { countRoll, nextOnTap, seatNames, type AttendanceMarkChange, type AttendanceRollEntry } from '../roll-call-model'

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

function entry(n: number, name: string, mark: AttendanceRollEntry['attendanceEventCategoryDescriptor'] = 'In Attendance', extra: Partial<AttendanceRollEntry> = {}): AttendanceRollEntry {
  return { personId: id(n), name, firstName: name.split(' ')[0], rollNumber: n, attendanceEventCategoryDescriptor: mark, ...extra }
}

const CLASS: AttendanceRollEntry[] = [
  entry(1, 'Aarav Sharma'),
  entry(2, 'Anu Sharma'),
  entry(3, 'Bibek Thapa'),
  entry(4, 'Aarav Gurung'),
]

function Harness(props: Partial<RollCallProps> & { initial: AttendanceRollEntry[]; spy?: (c: AttendanceMarkChange) => void }) {
  const { initial, spy, ...rest } = props
  const [roll, setRoll] = useState(initial)
  return (
    <RollCall
      kind="everyday"
      label="Grade 7 B"
      saveLabel="Save attendance"
      onSave={() => {}}
      locale="en-US"
      timeZone="UTC"
      now={() => new Date('2026-12-16T10:12:00Z')}
      {...rest}
      roll={roll}
      onMark={(change) => {
        spy?.(change)
        setRoll((r) => r.map((e) => (e.personId === change.personId ? { ...e, attendanceEventCategoryDescriptor: change.attendanceEventCategoryDescriptor, arrivalTime: change.arrivalTime ?? null } : e)))
      }}
    />
  )
}

beforeAll(() => {
  initI18n()
})

beforeEach(() => {
  window.localStorage.clear()
})

describe('roll model', () => {
  it('maps taps to Ed-Fi attendance event categories', () => {
    expect(nextOnTap('everyday', 'here')).toBe('Unexcused Absence')
    expect(nextOnTap('everyday', 'absent')).toBe('In Attendance')
    expect(nextOnTap('everyday', 'late')).toBe('In Attendance')
    expect(nextOnTap('safety', 'uncounted')).toBe('In Attendance')
    expect(nextOnTap('safety', 'here')).toBeNull()
  })

  it('counts and names: full names only where a first name repeats', () => {
    const roll = [...CLASS, entry(5, 'Sita Rai', null), entry(6, 'Gita Rai', 'Tardy'), entry(7, 'Mina Rai', 'In Attendance', { away: 'Out till Sun' })]
    expect(countRoll(roll)).toEqual({ total: 6, here: 4, absent: 0, late: 1, uncounted: 1 })
    const names = seatNames(roll)
    expect(names.get(id(1))).toBe('Aarav Sharma')
    expect(names.get(id(2))).toBe('Anu')
  })
})

describe('<RollCall> everyday (RC-2, RC-3, RC-5, RC-6)', () => {
  it('starts answered: every seat is a button named for the person and their mark', () => {
    render(<Harness initial={CLASS} />)
    const grid = screen.getByRole('list', { name: 'Grade 7 B' })
    expect(within(grid).getAllByRole('button')).toHaveLength(4)
    expect(screen.getByRole('button', { name: 'Bibek Thapa, here' })).toBeInTheDocument()
    expect(screen.getByText('Nobody yet')).toBeInTheDocument()
    expect(screen.getByText('Bibek')).toBeInTheDocument()
    expect(screen.getAllByText('Aarav Sharma').length).toBeGreaterThan(0)
  })

  it('a tap marks Absent with a word, puts the face in the tray and counts it; a tap again undoes', () => {
    const spy = vi.fn()
    render(<Harness initial={CLASS} spy={spy} />)
    fireEvent.click(screen.getByRole('button', { name: 'Bibek Thapa, here' }))
    expect(spy).toHaveBeenLastCalledWith({ personId: id(3), attendanceEventCategoryDescriptor: 'Unexcused Absence' })
    const seat = screen.getByRole('button', { name: 'Bibek Thapa, Absent' })
    expect(seat).toHaveAttribute('data-mark', 'absent')
    expect(within(seat).getByText('Absent')).toBeInTheDocument()
    const tray = screen.getByRole('region', { name: 'Not here' })
    expect(within(tray).getByRole('button', { name: 'Bibek Thapa, mark here' })).toBeInTheDocument()
    expect(document.querySelector('[aria-live="polite"]')!.textContent).toBe('3 here · 1 absent · 0 late')

    fireEvent.click(within(tray).getByRole('button', { name: 'Bibek Thapa, mark here' }))
    expect(screen.getByRole('button', { name: 'Bibek Thapa, here' })).toBeInTheDocument()
  })

  it('Came in marks Late with the time', () => {
    const spy = vi.fn()
    render(<Harness initial={CLASS} spy={spy} />)
    fireEvent.click(screen.getByRole('button', { name: 'Anu Sharma, here' }))
    fireEvent.click(screen.getByRole('button', { name: 'Came in' }))
    expect(spy).toHaveBeenLastCalledWith({ personId: id(2), attendanceEventCategoryDescriptor: 'Tardy', arrivalTime: '2026-12-16T10:12:00.000Z' })
    expect(screen.getByRole('button', { name: 'Anu Sharma, Late · 10:12 AM' })).toHaveAttribute('data-mark', 'late')
    expect(screen.queryByRole('button', { name: 'Came in' })).toBeNull()
  })

  it('names who is on leave in one line under the grid, and says it is offline in a banner, not the foot', () => {
    render(<Harness initial={CLASS} onLeave={[{ name: 'Sita Thapa', until: 'Friday' }]} pending />)
    expect(screen.getByText('On leave: Sita Thapa until Friday')).toBeInTheDocument()
    expect(screen.getByText("You're offline. Attendance saves on this phone and sends when you're back.")).toBeInTheDocument()
    expect(screen.queryByText('Saved on this phone · sends when online')).toBeNull()
  })

  it('has one filled button naming the result', () => {
    const onSave = vi.fn()
    render(<Harness initial={CLASS} onSave={onSave} />)
    fireEvent.click(screen.getByRole('button', { name: 'Save attendance' }))
    expect(onSave).toHaveBeenCalledOnce()
  })

  it('offers Cancel beside Save where the consumer can go back', () => {
    const onCancel = vi.fn()
    render(<Harness initial={CLASS} onCancel={onCancel} />)
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onCancel).toHaveBeenCalledOnce()
  })

  it('once saved, turns the tray into Add a reason rows and drops Came in and Save', () => {
    const onAddReason = vi.fn()
    const roll = [entry(1, 'Aarav Sharma'), entry(2, 'Anu Sharma', 'Unexcused Absence'), entry(3, 'Bibek Thapa', 'Tardy', { arrivalTime: '2026-12-16T10:12:00Z' })]
    render(<Harness initial={roll} saved savedNote="Saved at 10:41 AM." onAddReason={onAddReason} />)
    expect(screen.getByText('Saved at 10:41 AM.')).toBeInTheDocument()
    const reasons = screen.getByRole('region', { name: 'Add a reason (optional)' })
    expect(within(within(reasons).getByRole('list')).getAllByRole('listitem')).toHaveLength(2)
    expect(within(reasons).getByText('Absent')).toBeInTheDocument()
    expect(within(reasons).getByText('Late · 10:12 AM')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Came in' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Save attendance' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Add reason', description: /Anu Sharma/ }))
    expect(onAddReason).toHaveBeenCalledWith(id(2))
  })
})

describe('<RollCall> Take attendance rulings (Academics hand-in 23: T-1, T-3, T-5, tray heading)', () => {
  const ROOM: AttendanceRollEntry[] = [
    entry(1, 'Naomi Thompson', 'In Attendance', { note: 'Absent yesterday' }),
    entry(2, 'Wyatt Campbell', 'In Attendance', { note: 'Family note' }),
    entry(3, 'Owen Wright'),
    entry(4, 'Simon Myers'),
  ]

  it('names the tray "Came in late" only while everyone in it is late', () => {
    render(<Harness initial={ROOM} />)
    expect(screen.getByRole('region', { name: 'Not here' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Owen Wright, here' }))
    fireEvent.click(screen.getByRole('button', { name: 'Came in' }))
    expect(screen.getByRole('region', { name: 'Came in late' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Simon Myers, here' }))
    expect(screen.getByRole('region', { name: 'Not here' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Came in late' })).toBeNull()
  })

  it('reads yesterday\'s absence and family notes above the tray, and marks the seat while here', () => {
    render(
      <Harness
        initial={ROOM}
        notes={['Absent yesterday: Naomi Thompson', "Note from Wyatt Campbell's family: leaves at 1:00 PM for the dentist."]}
      />,
    )
    const line = screen.getByText('Absent yesterday: Naomi Thompson')
    const tray = screen.getByRole('region', { name: 'Not here' })
    expect(line.compareDocumentPosition(tray) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const seat = screen.getByRole('button', { name: 'Naomi Thompson, here, Absent yesterday' })
    expect(seat).toHaveAttribute('data-mark', 'here')
    expect(within(seat).getByText('Absent yesterday')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Wyatt Campbell, here, Family note' })).toBeInTheDocument()
    fireEvent.click(seat)
    expect(screen.getByRole('button', { name: 'Naomi Thompson, Absent' })).toBeInTheDocument()
  })

  it('while saving: the button reads Saving…, the seats, tray and Cancel stop taking taps', () => {
    const spy = vi.fn()
    const onSave = vi.fn()
    const onCancel = vi.fn()
    const roll = [entry(3, 'Owen Wright', 'Unexcused Absence'), entry(4, 'Simon Myers')]
    render(<Harness initial={roll} spy={spy} onSave={onSave} onCancel={onCancel} saving />)
    expect(screen.queryByRole('button', { name: 'Save attendance' })).toBeNull()
    const busy = screen.getByRole('button', { name: 'Saving…' })
    expect(busy).toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(busy)
    expect(onSave).not.toHaveBeenCalled()
    const cancel = screen.getByRole('button', { name: 'Cancel' })
    expect(cancel).toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(cancel)
    expect(onCancel).not.toHaveBeenCalled()
    const grid = screen.getByRole('list', { name: 'Grade 7 B' })
    expect(grid.closest('section')).toHaveAttribute('inert')
    expect(screen.getByText('Not here').closest('section')).toHaveAttribute('inert')
  })

  it('takes the leave line in the page\'s own words', () => {
    render(<Harness initial={ROOM} onLeave={[{ name: 'Zoe Morris', until: 'Friday' }]} leaveLine="Sick leave asked until Friday: Zoe Morris" />)
    expect(screen.getByText('Sick leave asked until Friday: Zoe Morris')).toBeInTheDocument()
    expect(screen.queryByText(/^On leave:/)).toBeNull()
  })

  it('a failed save keeps the marks, says so beside the button and tries again (FR-4)', () => {
    const onSave = vi.fn()
    render(<Harness initial={ROOM} onSave={onSave} saveFail={{ title: 'Couldn’t save attendance.', detail: 'Your marks are kept.' }} />)
    expect(screen.getByRole('alert')).toHaveTextContent('Couldn’t save attendance. Your marks are kept.')
    expect(screen.queryByRole('button', { name: 'Save attendance' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(onSave).toHaveBeenCalled()
  })

  it('reopened after saving, names the save it changes above the roll and reads Save changes (T-4)', () => {
    render(<Harness initial={ROOM} saveLabel="Save changes" changeNote="Changing the 10:12 AM save." />)
    const banner = screen.getByText('Changing the 10:12 AM save.')
    expect(banner.compareDocumentPosition(screen.getByRole('list', { name: 'Grade 7 B' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeInTheDocument()
  })

  it('once saved, a row with a reason reads it after the mark and its button becomes Change', () => {
    const onAddReason = vi.fn()
    const roll = [entry(4, 'Simon Myers', 'Excused Absence', { reason: 'Sick · excused' }), entry(3, 'Owen Wright', 'Unexcused Absence')]
    render(<Harness initial={roll} saved onAddReason={onAddReason} />)
    const reasons = screen.getByRole('region', { name: 'Add a reason (optional)' })
    expect(within(reasons).getByText('Absent · Sick · excused')).toBeInTheDocument()
    fireEvent.click(within(reasons).getByRole('button', { name: 'Change', description: /Simon Myers/ }))
    expect(onAddReason).toHaveBeenCalledWith(id(4))
    expect(within(reasons).getByRole('button', { name: 'Add reason', description: /Owen Wright/ })).toBeInTheDocument()
  })
})

describe('<RollCall> keys and menu (RC-8)', () => {
  it('moves seat to seat in reading order with one tab stop, L for late, H for here', () => {
    const spy = vi.fn()
    render(<Harness initial={CLASS} spy={spy} />)
    const first = screen.getByRole('button', { name: 'Aarav Sharma, here' })
    expect(first).toHaveAttribute('tabindex', '0')
    expect(screen.getByRole('button', { name: 'Anu Sharma, here' })).toHaveAttribute('tabindex', '-1')
    first.focus()
    fireEvent.keyDown(first, { key: 'ArrowRight' })
    const second = screen.getByRole('button', { name: 'Anu Sharma, here' })
    expect(second).toHaveFocus()
    fireEvent.keyDown(second, { key: 'l' })
    expect(spy).toHaveBeenLastCalledWith(expect.objectContaining({ personId: id(2), attendanceEventCategoryDescriptor: 'Tardy' }))
    fireEvent.keyDown(screen.getByRole('button', { name: /^Anu Sharma, Late/ }), { key: 'h' })
    expect(spy).toHaveBeenLastCalledWith({ personId: id(2), attendanceEventCategoryDescriptor: 'In Attendance' })
  })

  it('opens Here, Absent and Late by Shift+F10, right click and long press', () => {
    vi.useFakeTimers()
    try {
      render(<Harness initial={CLASS} />)
      const seat = screen.getByRole('button', { name: 'Bibek Thapa, here' })
      fireEvent.keyDown(seat, { key: 'F10', shiftKey: true })
      const menu = screen.getByRole('menu', { name: 'Marks for Bibek Thapa' })
      expect(within(menu).getAllByRole('menuitem').map((b) => b.textContent)).toEqual(['Here', 'Absent', 'Late'])
      expect(within(menu).getByRole('menuitem', { name: 'Here' })).toHaveFocus()
      fireEvent.keyDown(menu, { key: 'Escape' })
      expect(screen.queryByRole('menu')).toBeNull()

      fireEvent.contextMenu(seat)
      fireEvent.click(within(screen.getByRole('menu')).getByRole('menuitem', { name: 'Absent' }))
      expect(screen.getByRole('button', { name: 'Bibek Thapa, Absent' })).toBeInTheDocument()

      const other = screen.getByRole('button', { name: 'Anu Sharma, here' })
      fireEvent.touchStart(other, { touches: [{ clientX: 10, clientY: 10 }] })
      act(() => vi.advanceTimersByTime(600))
      expect(screen.getByRole('menu', { name: 'Marks for Anu Sharma' })).toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })

  it('shows the same roll as name rows and remembers the choice per person', () => {
    const { unmount } = render(<Harness initial={CLASS} viewerId="u1" />)
    expect(screen.getByRole('group', { name: 'Show the class as' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'List' }))
    expect(screen.getByRole('button', { name: 'List' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Bibek Thapa, here' })).toHaveTextContent('Bibek Thapa')
    unmount()
    render(<Harness initial={CLASS} viewerId="u1" />)
    expect(screen.getByRole('button', { name: 'List' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'Bibek Thapa, here' }))
    expect(screen.getByRole('button', { name: 'Bibek Thapa, Absent' })).toBeInTheDocument()
  })
})

describe('<RollCall> safety (RC-4)', () => {
  const NIGHT = [entry(1, 'Sabina Rai', null), entry(2, 'Asha Gurung', null), entry(3, 'Rita Joshi', 'In Attendance', { away: 'Out till Sun 4 PM' })]

  it('starts hollow, counts head by head, and blocks Save with the reason until everyone is In or Missing', () => {
    const onSave = vi.fn()
    render(<Harness kind="safety" initial={NIGHT} onSave={onSave} saveLabel="Save attendance" />)
    expect(screen.getByText(/0 of 2/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sabina Rai, not counted yet' })).toHaveAttribute('data-mark', 'uncounted')
    expect(screen.getByRole('button', { name: 'Rita Joshi, Out till Sun 4 PM' })).toHaveAttribute('aria-disabled', 'true')
    const save = screen.getByRole('button', { name: 'Save attendance' })
    expect(save).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByText('2 still to count')).toBeInTheDocument()
    fireEvent.click(save)
    expect(onSave).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Sabina Rai, not counted yet' }))
    expect(screen.getByText(/1 of 2/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('link', { name: 'See who' }))
    const sheet = screen.getByRole('dialog')
    fireEvent.click(within(sheet).getByRole('button', { name: 'Missing' }))
    expect(screen.getByRole('button', { name: 'Asha Gurung, Missing' })).toBeInTheDocument()
    expect(screen.getByText('1 missing')).toBeInTheDocument()
  })

  it('saving with anyone Missing asks once', () => {
    const onSave = vi.fn()
    render(<Harness kind="safety" initial={[entry(1, 'Sabina Rai', 'Unexcused Absence')]} onSave={onSave} saveLabel="Save attendance" />)
    fireEvent.click(screen.getByRole('button', { name: 'Save attendance' }))
    expect(onSave).not.toHaveBeenCalled()
    const dialog = screen.getByRole('alertdialog')
    expect(within(dialog).getByText('Save with 1 missing?')).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save attendance' }))
    expect(onSave).toHaveBeenCalledOnce()
  })

  const MISSING = [entry(1, 'Sabina Rai', 'Unexcused Absence')]
  const ask = (extra: { callsNow?: boolean; pending?: boolean }) => {
    render(<Harness kind="safety" initial={MISSING} onSave={vi.fn()} saveLabel="Save attendance" {...extra} />)
    fireEvent.click(screen.getByRole('button', { name: /^Save/ }))
    return screen.getByRole('alertdialog')
  }

  it('tells a residence head to call the principal, and the principal to make the calls', () => {
    expect(ask({})).toHaveTextContent("Missing: Sabina Rai. EdForge doesn't call anyone. Call the principal now.")
    cleanup()
    expect(ask({ callsNow: true })).toHaveTextContent("EdForge doesn't call anyone. Make the calls now.")
  })

  it('offline, says no one else sees it yet', () => {
    const dialog = ask({ pending: true })
    expect(dialog).toHaveTextContent("You're offline, with 1 missing")
    expect(dialog).toHaveTextContent('Sabina Rai is saved as missing on this phone only. No one else sees it until the phone is online.')
    expect(within(dialog).getByRole('button', { name: 'Save on this phone' })).toBeInTheDocument()
  })
})

describe('<RollCall> past days (not marked, clear, read only)', () => {
  const day = [entry(1, 'Aarav Sharma'), entry(2, 'Anu Sharma', 'Unexcused Absence'), entry(3, 'Bibek Thapa', null)]
  const menuOn = (name: RegExp) => fireEvent.contextMenu(screen.getByRole('button', { name }))

  it('an unmarked seat reads Not marked, in its own tray group and in the count', () => {
    render(<Harness initial={day} showNotMarked />)
    expect(screen.getByRole('button', { name: 'Bibek Thapa, Not marked' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Not marked' })).toBeInTheDocument()
    expect(screen.getByText((_, el) => el?.textContent === '1 here · 1 absent · 0 late · 1 not marked' && el.classList.contains('whitespace-nowrap'))).toBeInTheDocument()
  })

  it('without showNotMarked the roll is as it was', () => {
    render(<Harness initial={day} />)
    expect(screen.queryByRole('heading', { name: 'Not marked' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Bibek Thapa, not counted yet' })).toBeInTheDocument()
    menuOn(/Anu Sharma, Absent/)
    expect(screen.queryByRole('menuitem', { name: 'Clear saved mark' })).not.toBeInTheDocument()
    expect(screen.queryByRole('menuitemradio')).not.toBeInTheDocument()
  })

  it('the menu ticks the mark and offers Clear saved mark only where one is saved', () => {
    const onClear = vi.fn()
    render(<Harness initial={day} showNotMarked onClear={onClear} clearable={new Set([id(2)])} />)
    menuOn(/Anu Sharma, Absent/)
    expect(screen.getByRole('menuitemradio', { name: 'Absent' })).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(screen.getByRole('menuitem', { name: 'Clear saved mark' }))
    expect(onClear).toHaveBeenCalledWith(id(2))
    menuOn(/Aarav Sharma, here/)
    expect(screen.queryByRole('menuitem', { name: 'Clear saved mark' })).not.toBeInTheDocument()
  })

  it('from the keyboard, "Came in" and "mark here" leave the focus on that face', async () => {
    const user = userEvent.setup()
    render(<Harness initial={[entry(1, 'Aarav Sharma'), entry(2, 'Anu Sharma', 'Unexcused Absence')]} />)
    screen.getByRole('button', { name: 'Came in' }).focus()
    await user.keyboard('{Enter}')
    expect(document.activeElement).toHaveAttribute('data-mark', 'late')
    screen.getByRole('button', { name: /mark here/ }).focus()
    await user.keyboard('{Enter}')
    expect(document.activeElement).toHaveAttribute('data-mark', 'here')
  })

  it('after saving, the focus goes to the saved rows, not the top of the page', async () => {
    const user = userEvent.setup()
    function Saving() {
      const [saved, setSaved] = useState(false)
      return <Harness initial={day} saved={saved} savedNote="Saved at 10:41 AM." onSave={() => setSaved(true)} />
    }
    render(<Saving />)
    screen.getByRole('button', { name: 'Save attendance' }).focus()
    await user.keyboard('{Enter}')
    expect(document.activeElement).not.toBe(document.body)
    expect(document.activeElement).toContainElement(screen.getByText('Saved at 10:41 AM.'))
  })

  it('can leave out Came in', () => {
    render(<Harness initial={day} cameInAction={false} />)
    expect(screen.queryByRole('button', { name: 'Came in' })).not.toBeInTheDocument()
  })

  it('saved: its own heading, unmarked listed with no reason to give', () => {
    render(<Harness initial={day} showNotMarked saved savedTitle="Not here" onAddReason={() => {}} />)
    expect(screen.getByRole('heading', { name: 'Not here' })).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Add reason' })).toHaveLength(1)
  })

  it('nothing saved: "Not marked" counts until 8 are left, then names them, and an empty "Not here" is left out', () => {
    const nine = Array.from({ length: 9 }, (_, i) => entry(i + 1, `Student${i + 1} Rai`, null))
    render(<Harness initial={nine} showNotMarked trayHint={false} />)
    const tray = screen.getByRole('heading', { name: 'Not marked' }).parentElement!
    expect(tray).toHaveTextContent('9')
    expect(screen.queryByRole('heading', { name: 'Not here' })).toBeNull()
    expect(screen.getAllByText('Student1')).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: /Student9/ }))
    expect(screen.getAllByText('Student1')).toHaveLength(2)
  })

  it('read only: a tap and the menu change nothing', () => {
    const spy = vi.fn()
    render(<Harness initial={day} saved readOnly spy={spy} />)
    fireEvent.click(screen.getByRole('button', { name: /Aarav Sharma/ }))
    menuOn(/Aarav Sharma/)
    expect(spy).not.toHaveBeenCalled()
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('save blocked: the button is off and nothing is saved', () => {
    const onSave = vi.fn()
    render(<Harness initial={day} showNotMarked saveBlocked onSave={onSave} />)
    const button = screen.getAllByRole('button', { name: 'Save attendance' })[0]
    expect(button).toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(button)
    expect(onSave).not.toHaveBeenCalled()
  })
})

describe('<RollCall> a tapped seat holds still', () => {
  it('scrolls the page by as much as the tray pushed the seat down', async () => {
    render(<Harness initial={CLASS} />)
    const seat = screen.getByRole('button', { name: /^Bibek/ })
    // 300 before the mark, 318 once the face has entered the tray above it.
    const tops = [300, 318]
    seat.getBoundingClientRect = () => ({ top: tops.length > 1 ? tops.shift()! : tops[0] }) as DOMRect
    const before = document.documentElement.scrollTop
    await userEvent.click(seat)
    expect(document.documentElement.scrollTop - before).toBe(18)
    document.documentElement.scrollTop = before
  })
})
