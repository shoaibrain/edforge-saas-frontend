import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CALENDAR_LAYERS, createKindRegistry, type LayerId, type LayerState } from '../../engine'
import { CalendarBar, useCalendarFilters, type CalendarBarProps } from '..'

const kinds = createKindRegistry()
const state = (id: LayerId, more: Partial<LayerState> = {}): LayerState => ({ id, count: 3, hidden: false, absent: false, unavailable: false, ...more })

function Bar({ layers = CALENDAR_LAYERS.map((l) => state(l.id, { absent: l.id === 'fees' })), ...props }: Partial<CalendarBarProps>) {
  const { hidden, find, setFind, toggle, alone } = useCalendarFilters()
  return <CalendarBar showing={{ name: 'Whole school' }} kinds={kinds} find={find} onFind={setFind} onToggle={toggle} onAlone={alone} layers={layers.map((l) => ({ ...l, hidden: hidden.has(l.id) }))} counts {...props} />
}
const layers = () => within(screen.getByRole('group', { name: 'Layers' })).getAllByRole('button')
const on = () => layers().filter((chip) => chip.getAttribute('aria-pressed') === 'true').map((chip) => chip.textContent)
const chip = (name: string) => screen.getByRole('button', { name })
/** A press as a pointer makes it: its click carries a detail of 1. */
const hold = (el: HTMLElement, ms: number) => {
  fireEvent.pointerDown(el, { button: 0 })
  act(() => void vi.advanceTimersByTime(ms))
  fireEvent.pointerUp(el)
  fireEvent.click(el, { detail: 1 })
}

describe('CalendarBar', () => {
  beforeEach(() => void vi.useFakeTimers({ shouldAdvanceTime: true }))
  afterEach(() => void vi.useRealTimers())

  it('names whose calendar it is and shows each layer the viewer has, with its count', () => {
    render(<Bar />)
    expect(screen.getByRole('button', { name: 'Showing: Whole school' })).toHaveAttribute('aria-haspopup', 'menu')
    expect(layers().map((each) => each.getAttribute('aria-label'))).toEqual(['Events, 3', 'Health and care, 3', 'Holidays', 'Terms and exams, 3', 'Staff, 3', 'Leave, 3'])
  })

  it('leaves the counts out where a view does not count, and marks a layer that could not be read as off', () => {
    render(<Bar counts={false} layers={[state('events'), state('exams', { unavailable: true })]} />)
    expect(layers().map((each) => each.getAttribute('aria-label'))).toEqual(['Events', 'Terms and exams, hidden'])
  })

  it('leaves out a layer with nothing on it this week, but never the holidays or one that could not be read', () => {
    const week = [state('events'), state('holidays', { count: 0 }), state('exams', { count: 0 }), state('fees', { count: 0, unavailable: true })]
    const { rerender } = render(<Bar layers={week} />)
    expect(layers().map((each) => each.getAttribute('aria-label'))).toEqual(['Events, 3', 'Holidays', 'Fees, hidden'])
    rerender(<Bar layers={week} counts={false} />)
    expect(layers()).toHaveLength(4)
  })

  it('leaves the same layers out of the sheet on a phone', async () => {
    render(<Bar phone layers={[state('events'), state('holidays', { count: 0 }), state('exams', { count: 0 })]} />)
    fireEvent.click(chip('Layers'))
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getAllByRole('button').filter((each) => each.hasAttribute('aria-pressed')).map((each) => each.textContent)).toEqual(['Events3 this week', 'Holidays'])
  })

  it('hides a layer on a tap and shows it on the next', () => {
    render(<Bar />)
    hold(chip('Staff, 3'), 50)
    expect(chip('Staff, 3, hidden')).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(chip('Staff, 3, hidden'))
    expect(on()).toHaveLength(6)
  })

  it('shows one layer alone on a press and hold, and them all again on the next', () => {
    render(<Bar />)
    hold(chip('Terms and exams, 3'), 600)
    expect(on()).toEqual(['Exams3'])
    hold(chip('Terms and exams, 3'), 600)
    expect(on()).toHaveLength(6)
  })

  it('takes a right click or the menu key for a hold, and still answers the keyboard after it', () => {
    render(<Bar />)
    fireEvent.contextMenu(chip('Leave, 3'))
    expect(on()).toEqual(['Leave3'])
    fireEvent.click(chip('Leave, 3'), { detail: 0 })
    expect(on()).toEqual([])
  })

  it('lets go of a hold when the finger moves off', () => {
    render(<Bar />)
    const staff = chip('Staff, 3')
    fireEvent.pointerDown(staff, { button: 0, clientX: 0, clientY: 0 })
    fireEvent.pointerMove(staff, { clientX: 40, clientY: 0 })
    act(() => void vi.advanceTimersByTime(600))
    expect(on()).toHaveLength(6)
  })

  it('opens Find from its icon into the field, and Escape clears it and gives the icon the focus', () => {
    render(<Bar />)
    fireEvent.click(chip('Find a class, room or event'))
    const field = screen.getByRole('searchbox', { name: 'Find a class, room or event' })
    expect(field).toHaveFocus()
    fireEvent.change(field, { target: { value: 'exam' } })
    fireEvent.blur(field)
    expect(screen.getByRole('searchbox')).toHaveValue('exam')
    fireEvent.keyDown(screen.getByRole('searchbox'), { key: 'Escape' })
    expect(screen.queryByRole('searchbox')).toBeNull()
    expect(chip('Find a class, room or event')).toHaveFocus()
  })

  it('opens Find with a slash before the school’s own search hears it, but never while typing', () => {
    const search = vi.fn((event: KeyboardEvent) => event.defaultPrevented)
    window.addEventListener('keydown', search)
    render(
      <>
        <Bar />
        <input aria-label="other" />
      </>,
    )
    fireEvent.keyDown(screen.getByLabelText('other'), { key: '/' })
    expect(screen.queryByRole('searchbox')).toBeNull()
    fireEvent.keyDown(document.body, { key: '/' })
    expect(screen.getByRole('searchbox')).toHaveFocus()
    expect(search.mock.results.map((r) => r.value)).toEqual([false, true])
    fireEvent.blur(screen.getByRole('searchbox'))
    expect(screen.queryByRole('searchbox')).toBeNull()
    window.removeEventListener('keydown', search)
  })

  it('keeps the layers behind one button on a phone, which counts what is hidden', async () => {
    render(<Bar phone />)
    expect(screen.getByRole('button', { name: 'Showing: Whole school' })).toHaveTextContent(/^Whole school$/)
    expect(screen.queryByRole('group', { name: 'Layers' })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Find/ })).toBeNull()
    fireEvent.click(chip('Layers'))
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getByText('Tap to show or hide. Hold to show one alone.')).toBeInTheDocument()
    fireEvent.click(within(sheet).getByRole('button', { name: /^Staff/ }))
    expect(within(sheet).getByRole('button', { name: /^Staff/ })).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(within(sheet).getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(chip('Layers, 1 hidden')).toHaveTextContent('1 hidden')
  })
})
