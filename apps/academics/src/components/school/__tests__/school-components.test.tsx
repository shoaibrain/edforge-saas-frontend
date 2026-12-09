import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { Flag, PulseBand, PulseSection, StackBar } from '@edforge/ui'
import { SeatMeter, TODAY_TONE, TodayChip } from '../Chips'
import { seatState } from '../../../lib/school/seats'

describe('seatState', () => {
  it('flags full and under 40%, and nothing without a limit', () => {
    expect(seatState(30, 30)).toBe('full')
    expect(seatState(31, 30)).toBe('full')
    expect(seatState(11, 30)).toBe('low')
    expect(seatState(12, 30)).toBe('ok')
    expect(seatState(5, 0)).toBe('none')
    expect(seatState(5, null)).toBe('none')
  })
})

describe('Pulse', () => {
  it('renders a labelled band with its sections', () => {
    render(
      <PulseBand label="Where the school stands" head={<span>Year strip</span>}>
        <PulseSection tone="blue" label="Attendance" value="3 of 7" unit="classrooms" caption="3 not marked" />
      </PulseBand>,
    )
    expect(screen.getByRole('region', { name: 'Where the school stands' })).toBeInTheDocument()
    expect(screen.getByText('3 of 7')).toBeInTheDocument()
    expect(screen.getByText('Year strip')).toBeInTheDocument()
  })

  it('names its share bar for screen readers', () => {
    render(<StackBar label="3 taken, 1 in progress, 3 not marked" parts={[{ value: 3, tone: 'done' }, { value: 1, tone: 'part' }, { value: 3, tone: 'rest' }]} />)
    expect(screen.getByRole('img', { name: '3 taken, 1 in progress, 3 not marked' })).toBeInTheDocument()
  })

  it('a flag is a pressed toggle', () => {
    const onClick = vi.fn()
    render(<Flag tone="orange" count={1} label="full" pressed onClick={onClick} />)
    const btn = screen.getByRole('button', { name: '1 full' })
    expect(btn).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(btn)
    expect(onClick).toHaveBeenCalled()
  })
})

describe('chips', () => {
  it('says today in words', () => {
    render(<TodayChip today={{ state: 'in_progress', recorded: 12, total: 30 }} />)
    expect(screen.getByText('12 of 30 marked')).toBeInTheDocument()
  })

  it('has one tone per attendance status, as the phone (S13-01): taken success, not taken warning', () => {
    expect(TODAY_TONE).toEqual({ taken: 'success', in_progress: 'warning', not_taken: 'warning', off: 'neutral' })
    const { unmount } = render(<TodayChip today={{ state: 'not_taken', recorded: 0, total: 30 }} />)
    expect(document.querySelector('span')!.className).toContain('--state-warning-bg')
    unmount()
    render(<TodayChip today={{ state: 'taken', recorded: 30, total: 30 }} />)
    expect(document.querySelector('span')!.className).toContain('--state-success-bg')
  })

  it('reads seats out for screen readers', () => {
    render(<SeatMeter enrolled={30} max={30} />)
    expect(screen.getByText('30 of 30 seats filled')).toBeInTheDocument()
  })
})
