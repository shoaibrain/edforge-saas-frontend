import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createKindRegistry, type BellPeriod, type CalendarItem, type ScheduleDay } from '../../engine'
import { PhoneWeek, ScheduleList, type PhoneWeekDay, type ScheduleListProps } from '..'

const NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const week = (from = 7): PhoneWeekDay[] =>
  NAMES.map((name, i) => ({
    date: `2027-02-${String(from + i).padStart(2, '0')}`,
    name: from + i === 10 ? 'Today' : from + i === 11 ? 'Tomorrow' : name,
    weekday: name,
    initial: name[0]!,
    number: String(from + i),
    day: `February ${from + i}`,
    label: `${name}, February ${from + i}`,
    off: i === 0 || i === 6,
    ...(i === 6 && { closed: 'Saturday' }),
    ...(i === 0 && { skip: true }),
  }))
const bell: BellPeriod[] = [{ id: 'p1', name: 'Period 1', start: 570, end: 615 }]
const kinds = createKindRegistry()
const formatTime = (m: number) => `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, '0')} ${m >= 720 ? 'PM' : 'AM'}`
const item = (id: string, kind: string, start: string, more: Partial<CalendarItem> = {}): CalendarItem => ({ id, kind, title: id, start, ...more })
const base = { items: [], kinds, today: '2027-02-10', bells: { '2027-02-10': bell }, formatTime }
const list = (props: Partial<ScheduleListProps> = {}) => render(<ScheduleList {...base} days={week().slice(3)} {...props} />)

/** happy-dom has no layout, so a test says what is on screen. */
const watchers: { fire: (on: boolean, height?: number) => void; el?: Element }[] = []
class FakeObserver {
  me: (typeof watchers)[number]
  constructor(cb: IntersectionObserverCallback) {
    this.me = { fire: (on, height = 0) => cb([{ isIntersecting: on, boundingClientRect: { height } } as never], this as never) }
    watchers.push(this.me)
  }
  observe(el: Element) {
    this.me.el = el
  }
  disconnect() {
    watchers.splice(watchers.indexOf(this.me), 1)
  }
}
afterEach(() => {
  watchers.length = 0
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('ScheduleList', () => {
  it('reads a day as time, period, title, then whose it is, status, where and who', () => {
    list({ items: [item('Library visit', 'academic', '2027-02-10', { startMinute: 580, where: 'Library', who: '31 students', whose: 'Ethan', status: { word: '2 missing', tone: 'warning' } })] })
    const row = within(screen.getByRole('group', { name: 'Wednesday, February 10' })).getByRole('button')
    expect(row).toHaveTextContent('9:40 AMPeriod 1Library visitEthan · 2 missing · Library · 31 students')
    expect(screen.getByText('February 10 · 1 item')).toBeInTheDocument()
  })

  it('names an all-day item by its kind, or by the word its feed gives', () => {
    list({ items: [item('Allison Porter', 'leave', '2027-02-10'), item('2 assignments', 'academic', '2027-02-11', { dayWord: 'Due' })] })
    expect(screen.getByRole('button', { name: /Allison Porter/ })).toHaveTextContent('All dayLeave')
    expect(screen.getByRole('button', { name: /2 assignments/ })).toHaveTextContent('All dayDue')
  })

  it('shows a closed day as a line that opens nothing, and marks what the organization set', () => {
    list({ items: [item('Exams', 'exam', '2027-02-12', { fromOrganization: true })] })
    const closed = screen.getByRole('group', { name: 'Saturday, February 13' })
    expect(closed).toHaveTextContent('No schoolSaturday')
    expect(within(closed).queryByRole('button')).toBeNull()
    expect(screen.getByRole('button', { name: /Exams, Set by the organization/ })).toBeInTheDocument()
  })

  it('opens the row that was pressed and marks the open one as current', () => {
    const onSelect = vi.fn()
    list({ items: [item('a', 'club', '2027-02-10'), item('b', 'club', '2027-02-10')], selected: 'b', onSelect })
    fireEvent.click(screen.getByRole('button', { name: /a$/ }))
    expect(onSelect).toHaveBeenCalledWith('a')
    expect(document.querySelectorAll('[aria-current]')).toHaveLength(1)
    expect(document.querySelector('[data-item="b"]')).toHaveAttribute('aria-current', 'true')
  })

  it('reads the next week only when the person moves on, once, by wheel or by finger', () => {
    const onLater = vi.fn()
    list({ onLater })
    expect(onLater).not.toHaveBeenCalled()
    fireEvent.wheel(window, { deltaY: -40 })
    expect(onLater).not.toHaveBeenCalled()
    fireEvent.wheel(window, { deltaY: 40 })
    fireEvent.wheel(window, { deltaY: 40 })
    expect(onLater).toHaveBeenCalledTimes(1)
  })

  it('hears a swipe up on a list too short to scroll', () => {
    const onLater = vi.fn()
    list({ onLater })
    fireEvent.touchStart(window, { touches: [{ clientY: 400 }] })
    fireEvent.touchMove(window, { touches: [{ clientY: 390 }] })
    expect(onLater).not.toHaveBeenCalled()
    fireEvent.touchMove(window, { touches: [{ clientY: 300 }] })
    expect(onLater).toHaveBeenCalledTimes(1)
  })

  it('asks once for the week before when the person scrolls up to the start, and holds the place they were reading', () => {
    const scrollBy = vi.spyOn(window, 'scrollBy').mockImplementation(() => {})
    const days: ScheduleDay[] = week().slice(1)
    const items = [item('now', 'club', '2027-02-08')]
    const onEarlier = vi.fn()
    const { rerender } = render(<ScheduleList {...base} days={days} items={items} onEarlier={onEarlier} />)
    fireEvent.wheel(window, { deltaY: 40 })
    expect(onEarlier).not.toHaveBeenCalled()
    fireEvent.wheel(window, { deltaY: -40 })
    fireEvent.wheel(window, { deltaY: -40 })
    expect(onEarlier).toHaveBeenCalledTimes(1)

    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return { top: this.dataset.date === '2027-02-08' ? 240 : 0, bottom: 0, height: 0 } as DOMRect
    })
    rerender(<ScheduleList {...base} days={[...week(0 + 1).slice(0, 6), ...days]} items={[item('before', 'club', '2027-02-02'), ...items]} onEarlier={onEarlier} />)
    expect(scrollBy).toHaveBeenCalledWith({ top: 240, behavior: 'instant' })
  })

  it('draws nothing for a day far from the screen, keeps its height, and brings it back', () => {
    vi.stubGlobal('IntersectionObserver', FakeObserver)
    list({ items: [item('a', 'club', '2027-02-12')] })
    const friday = screen.getByRole('group', { name: 'Friday, February 12' })
    const watcher = watchers.find((each) => each.el === friday)!
    act(() => watcher.fire(false, 101))
    expect(friday).toBeEmptyDOMElement()
    expect(friday).toHaveStyle({ height: '101px' })
    act(() => watcher.fire(true))
    expect(within(friday).getByRole('button')).toBeInTheDocument()
    within(friday).getByRole('button').focus()
    act(() => watcher.fire(false, 101))
    expect(within(friday).getByRole('button')).toHaveFocus()
  })
})

describe('PhoneWeek', () => {
  function Week({ items }: { items: CalendarItem[] }) {
    const [picked, setPicked] = useState('2027-02-10')
    return <PhoneWeek {...base} items={items} days={week()} picked={picked} onPick={setPicked} dayHref={(day) => `?day=${day}`} />
  }
  const items = [
    ...[600, 660, 720].map((startMinute, i) => item(`w${i}`, 'club', '2027-02-10', { startMinute })),
    item('Science fair', 'academic', '2027-02-11', { startMinute: 540 }),
  ]

  it('opens on the picked day, with a dot for every two timed items', () => {
    render(<Week items={items} />)
    const today = screen.getByRole('tab', { description: 'Wednesday, February 10' })
    expect(today).toHaveAttribute('aria-selected', 'true')
    expect(today).toHaveAttribute('aria-current', 'date')
    expect(today.querySelectorAll('span i')).toHaveLength(2)
    expect(within(screen.getByRole('tabpanel')).getAllByRole('button')).toHaveLength(3)
  })

  it('says what the next day holds and goes there', () => {
    render(<Week items={items} />)
    fireEvent.click(screen.getByRole('link', { name: 'Tomorrow: 1 item, Science fair See Thursday' }))
    expect(screen.getByRole('tab', { selected: true })).toHaveAccessibleDescription('Thursday, February 11')
    expect(within(screen.getByRole('tabpanel')).getByRole('button')).toHaveTextContent('Science fair')
    expect(screen.getByRole('link', { name: 'Nothing on Friday See Friday' })).toBeInTheDocument()
  })

  it('names the first thing on the next day before who is away', () => {
    const away = { id: 'away', kind: 'leave', title: 'Ryan Doyle, sick leave', start: '2027-02-11' }
    const { rerender } = render(<Week items={[away, ...items]} />)
    expect(screen.getByRole('link', { name: 'Tomorrow: 2 items, Science fair first See Thursday' })).toBeInTheDocument()
    rerender(<Week items={[away]} />)
    expect(screen.getByRole('link', { name: 'Tomorrow: 1 item, Ryan Doyle, sick leave See Thursday' })).toBeInTheDocument()
  })

  it('leaves the next-day line out on a weekend', () => {
    render(<Week items={items} />)
    for (const day of ['Friday, February 12', 'Saturday, February 13', 'Sunday, February 7']) {
      fireEvent.click(screen.getByRole('tab', { description: day }))
      expect(screen.queryByRole('link', { name: /^(Tomorrow|Nothing|Saturday|Sunday|Monday)/ })).toBeNull()
    }
  })

  it('moves along the week with the arrow keys', () => {
    render(<Week items={items} />)
    fireEvent.keyDown(screen.getByRole('tab', { selected: true }), { key: 'ArrowLeft' })
    expect(screen.getByRole('tab', { description: 'Tuesday, February 9' })).toHaveFocus()
    expect(screen.getByRole('tab', { selected: true })).toHaveAccessibleDescription('Tuesday, February 9')
  })
})

describe('period names', () => {
  it('names periods only on the day the bell was read for, since a half or exam day rings differently', () => {
    const days = week().slice(3)
    const on = days.map((day, i) => item(`lesson ${i}`, 'school', day.date, { startMinute: 580 }))
    list({ days, items: on, bellDate: days[0]!.date })
    expect(screen.getAllByText('Period 1')).toHaveLength(1)
  })
})
