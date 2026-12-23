import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { TimeActions, TimeDateLine, TimeNav, TimeScheduleToggle, stepUnit, useTimeKeys, type TimeKeyHandlers } from '..'

describe('TimeNav', () => {
  it('names the step the view moves by and moves it', () => {
    const onPrevious = vi.fn(), onToday = vi.fn(), onNext = vi.fn()
    render(<TimeNav view="week" onPrevious={onPrevious} onToday={onToday} onNext={onNext} />)
    fireEvent.click(screen.getByRole('button', { name: 'Previous week' }))
    fireEvent.click(screen.getByRole('button', { name: 'Today' }))
    fireEvent.click(screen.getByRole('button', { name: 'Next week' }))
    expect([onPrevious, onToday, onNext].map((f) => f.mock.calls.length)).toEqual([1, 1, 1])
    expect(screen.getByRole('button', { name: 'Today' })).toHaveAttribute('title', 'Today · T')
  })

  it('moves Schedule by the week it loads', () => {
    expect(stepUnit('schedule')).toBe('week')
    render(<TimeNav view="schedule" onPrevious={() => {}} onToday={() => {}} onNext={() => {}} />)
    expect(screen.getByRole('button', { name: 'Next week' })).toBeInTheDocument()
  })
})

describe('TimeScheduleToggle', () => {
  it('is a pressed switch while Schedule shows', () => {
    const onToggle = vi.fn()
    const { rerender } = render(<TimeScheduleToggle on={false} onToggle={onToggle} />)
    fireEvent.click(screen.getByRole('button', { name: 'Schedule' }))
    expect(onToggle).toHaveBeenCalledOnce()
    rerender(<TimeScheduleToggle on onToggle={onToggle} />)
    expect(screen.getByRole('button', { name: 'Schedule' })).toHaveAttribute('aria-pressed', 'true')
  })
})

describe('TimeDateLine', () => {
  it('is text, not a dead button, until its dialog exists', () => {
    render(<TimeDateLine period="February 8 to 12, 2027" place="Week 9 of winter term" />)
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getByText('Week 9 of winter term')).toBeInTheDocument()
  })

  it('opens its dialog when one is given', () => {
    const onOpen = vi.fn()
    render(<TimeDateLine period="February 2027" place="Winter term" onOpen={onOpen} count="13 events" />)
    fireEvent.click(screen.getByRole('button'))
    expect(onOpen).toHaveBeenCalledOnce()
    expect(screen.getByText('13 events')).toHaveAttribute('aria-live', 'polite')
  })
})

describe('TimeActions', () => {
  it('keeps Add’s place as empty room for a role without it', () => {
    render(
      <TimeActions view="day" onPrevious={() => {}} onToday={() => {}} onNext={() => {}} onSchedule={() => {}}
        views={<div role="radiogroup" aria-label="View" />} addRoom={<span>Add event</span>} />,
    )
    const room = screen.getByText('Add event').parentElement!
    expect(room).toHaveAttribute('aria-hidden', 'true')
    expect(room).toHaveClass('invisible')
  })
})

function Keys(props: TimeKeyHandlers & { enabled?: boolean }) {
  useTimeKeys(props, props.enabled)
  return <><div role="textbox" aria-label="Find" contentEditable suppressContentEditableWarning tabIndex={0} /><div role="radiogroup" aria-label="View"><button type="button">Week</button></div></>
}

describe('useTimeKeys (CL-6)', () => {
  const make = () => ({ onToday: vi.fn(), onPrevious: vi.fn(), onNext: vi.fn(), onView: vi.fn(), views: ['day', 'week', 'month', 'term', 'year'] as const })

  it('T, arrows and D W M Y drive the calendar', () => {
    const h = make()
    render(<Keys {...h} />)
    for (const key of ['t', 'ArrowLeft', 'ArrowRight', 'd', 'W', 'm', 'y']) fireEvent.keyDown(document.body, { key })
    expect(h.onToday).toHaveBeenCalledOnce()
    expect(h.onPrevious).toHaveBeenCalledOnce()
    expect(h.onNext).toHaveBeenCalledOnce()
    expect(h.onView.mock.calls.map((c) => c[0])).toEqual(['day', 'week', 'month', 'year'])
  })

  it('stays out of typing, modifiers, controls with their own arrows, and touch', () => {
    const h = make()
    const { unmount } = render(<Keys {...h} />)
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 't' })
    fireEvent.keyDown(document.body, { key: 'd', metaKey: true })
    fireEvent.keyDown(screen.getByRole('button', { name: 'Week' }), { key: 'ArrowRight' })
    expect(h.onToday).not.toHaveBeenCalled()
    expect(h.onView).not.toHaveBeenCalled()
    expect(h.onNext).not.toHaveBeenCalled()
    unmount()
    const off = make()
    render(<Keys {...off} enabled={false} />)
    fireEvent.keyDown(document.body, { key: 't' })
    expect(off.onToday).not.toHaveBeenCalled()
  })

  it("ignores the letter of a view the role doesn't have", () => {
    const h = { ...make(), views: ['day', 'week', 'month'] as const }
    render(<Keys {...h} />)
    for (const key of ['y', 'd']) fireEvent.keyDown(document.body, { key })
    expect(h.onView.mock.calls.map((c) => c[0])).toEqual(['day'])
  })
})
