import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { Segmented } from '../Segmented'

const VIEWS = [
  { value: 'day', label: 'Day', key: 'D' },
  { value: 'week', label: 'Week', key: 'W' },
  { value: 'term', label: 'Term' },
] as const

describe('Segmented', () => {
  it('is a radio group with the choice checked and its key in the title', () => {
    render(<Segmented aria-label="View" options={VIEWS} value="week" onChange={() => {}} />)
    expect(screen.getByRole('radiogroup', { name: 'View' })).toBeTruthy()
    const week = screen.getByRole('radio', { name: 'Week' })
    expect(week.getAttribute('aria-checked')).toBe('true')
    expect(week.getAttribute('title')).toBe('Week · W')
    expect(week.getAttribute('aria-keyshortcuts')).toBe('W')
    expect(screen.getByRole('radio', { name: 'Term' }).hasAttribute('title')).toBe(false)
  })

  it('picks on click and moves with the arrows, wrapping', () => {
    const onChange = vi.fn()
    render(<Segmented aria-label="View" options={VIEWS} value="term" onChange={onChange} />)
    fireEvent.click(screen.getByRole('radio', { name: 'Day' }))
    fireEvent.keyDown(screen.getByRole('radio', { name: 'Term' }), { key: 'ArrowRight' })
    fireEvent.keyDown(screen.getByRole('radio', { name: 'Term' }), { key: 'ArrowLeft' })
    expect(onChange.mock.calls.map((c) => c[0])).toEqual(['day', 'day', 'week'])
  })

  it('keeps one tab stop, on the choice', () => {
    render(<Segmented aria-label="View" options={VIEWS} value="day" onChange={() => {}} />)
    expect(screen.getAllByRole('radio').map((r) => r.getAttribute('tabindex'))).toEqual(['0', '-1', '-1'])
  })

  it('can have none chosen, keeping the first as the tab stop', () => {
    render(<Segmented aria-label="View" options={VIEWS} value={null} onChange={() => {}} />)
    expect(screen.getAllByRole('radio').map((r) => r.getAttribute('aria-checked'))).toEqual(['false', 'false', 'false'])
    expect(screen.getAllByRole('radio')[0]!.getAttribute('tabindex')).toBe('0')
  })

  it('draws toggle buttons in a group when asked: pressed on the choice, each a tab stop, arrows still move', () => {
    const onChange = vi.fn()
    render(<Segmented pressed aria-label="View" options={VIEWS} value="week" onChange={onChange} />)
    // .ef-seg is how the structure probe knows these are segments, not presets.
    expect(screen.getByRole('group', { name: 'View' }).classList.contains('ef-seg')).toBe(true)
    expect(screen.queryByRole('radio')).toBeNull()
    const buttons = screen.getAllByRole('button')
    expect(buttons.map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'true', 'false'])
    expect(buttons.map((b) => b.getAttribute('tabindex'))).toEqual(['0', '0', '0'])
    fireEvent.keyDown(buttons[1]!, { key: 'ArrowRight' })
    expect(onChange).toHaveBeenCalledWith('term')
  })
})
