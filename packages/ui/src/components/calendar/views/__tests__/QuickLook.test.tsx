import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { createKindRegistry, quickLookOf, type BellPeriod, type CalendarItem } from '../../engine'
import { BellWeek, CalendarPane, QuickLookColumn, QuickLookPopover, QuickLookSheet, ScheduleList, type BellWeekDay } from '..'

const kinds = createKindRegistry()
const NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const days: BellWeekDay[] = NAMES.map((name, i) => ({ date: `2027-02-${String(7 + i).padStart(2, '0')}`, short: name.slice(0, 3), number: String(7 + i), weekday: name, label: `${name}, February ${7 + i}`, off: i === 0 || i === 6 }))
const bell: BellPeriod[] = [570, 630, 690, 750, 810, 870].map((start, i) => ({ id: `p${i}`, name: `Period ${i + 1}`, start, end: start + 60 }))
const formatTime = (m: number) => String(m)
const items: CalendarItem[] = [
  { id: 'fair', kind: 'academic', title: 'Science fair', start: '2027-02-09', startMinute: 600, endMinute: 660, where: 'Lab' },
  { id: 'back', kind: 'school', title: 'Back from the museum', start: '2027-02-11', startMinute: 600, endMinute: 660, status: { word: '3 haven’t seen it', tone: 'warning' } },
  { id: 'exam', kind: 'exam', title: 'Math exam', start: '2027-02-12', startMinute: 600, endMinute: 660 },
  { id: 'begin', kind: 'exam', title: 'Exams begin', start: '2027-02-12', opens: 'exam' },
]

function useLook() {
  const [open, setOpen] = useState<string>()
  const item = items.find((each) => each.id === open)
  const look = item && quickLookOf(item, { kinds, bell, formatDays: (day) => day, formatTime })
  return {
    selected: open,
    onSelect: (id: string) => setOpen(id === open ? undefined : id),
    look,
    props: { kinds, onClose: () => setOpen(undefined), actions: <a href="#open">Open</a> },
  }
}

function Week() {
  const { selected, onSelect, look, props } = useLook()
  return (
    <>
      <BellWeek days={days} bell={bell} items={items} kinds={kinds} formatTime={formatTime} selected={selected} onSelect={onSelect} look={look && <QuickLookPopover look={look} {...props} />} />
      <p>elsewhere</p>
    </>
  )
}
function Schedule() {
  const { selected, onSelect, look, props } = useLook()
  return (
    <CalendarPane aside={look && <QuickLookColumn look={look} {...props} />}>
      <ScheduleList days={days.map((day) => ({ ...day, name: day.label, day: day.label }))} items={items} kinds={kinds} today="2027-02-10" formatTime={formatTime} selected={selected} onSelect={onSelect} />
    </CalendarPane>
  )
}
function Phone() {
  const { onSelect, look, props } = useLook()
  return (
    <>
      <button type="button" data-item="back" onClick={() => onSelect('back')}>
        row
      </button>
      <QuickLookSheet look={look} {...props} />
    </>
  )
}
const press = (el: Element) => {
  fireEvent.pointerDown(el)
  fireEvent.click(el)
}
const tile = (name: RegExp) => screen.getByRole('button', { name })

describe('quick look', () => {
  it('opens beside its item with the focus in it, and gives the focus back on Escape', () => {
    render(<Week />)
    press(tile(/^Science fair/))
    const look = screen.getByRole('dialog', { name: 'Science fair' })
    expect(look).toHaveFocus()
    expect(look).toHaveTextContent('Class activity')
    expect(within(look).getByRole('link', { name: 'Open' })).toBeInTheDocument()
    fireEvent.keyDown(look, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(tile(/^Science fair/)).toHaveFocus()
  })

  it('stands right of its day in the first half of the week and left of it after', () => {
    render(<Week />)
    const place = () => screen.getByRole('dialog').parentElement!.style.left.replace(/\s+/g, ' ')
    press(tile(/^Science fair/))
    expect(place()).toBe('calc(136px + 0.4 * (100% - 192px))')
    press(tile(/^Back from/))
    expect(place()).toBe('calc(-216px + 0.6 * (100% - 192px))')
  })

  it('goes straight to another item, and closes on its own item, its button or a press elsewhere', () => {
    render(<Week />)
    press(tile(/^Science fair/))
    press(tile(/^Back from/))
    expect(screen.getByRole('dialog', { name: 'Back from the museum' })).toBeInTheDocument()
    press(tile(/^Back from/))
    expect(screen.queryByRole('dialog')).toBeNull()
    press(tile(/^Back from/))
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    press(tile(/^Back from/))
    fireEvent.pointerDown(screen.getByText('elsewhere'))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('opens the item an all-day line stands for', () => {
    render(<Week />)
    press(tile(/^Exams begin/))
    expect(screen.getByRole('dialog', { name: 'Math exam' })).toBeInTheDocument()
    expect(tile(/^Exams begin/)).toHaveAttribute('aria-expanded', 'true')
  })

  it('opens in a column beside the schedule and leaves the focus on the row', () => {
    render(<Schedule />)
    const row = tile(/Back from the museum/)
    row.focus()
    press(row)
    const column = screen.getByRole('complementary', { name: 'Quick look' })
    expect(within(column).getByText('3 haven’t seen it')).toBeInTheDocument()
    expect(row).toHaveFocus()
    expect(row).toHaveAttribute('aria-current', 'true')
    fireEvent.pointerDown(document.body)
    expect(screen.getByRole('complementary')).toBeInTheDocument()
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(screen.queryByRole('complementary')).toBeNull()
  })

  it('opens as a sheet on a phone, named by its kind and title', async () => {
    render(<Phone />)
    fireEvent.click(screen.getByRole('button', { name: 'row' }))
    const sheet = await screen.findByRole('dialog', { name: 'School event Back from the museum' })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })
})
