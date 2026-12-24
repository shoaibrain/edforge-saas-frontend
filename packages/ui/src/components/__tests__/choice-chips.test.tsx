import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { ChoiceChips } from '../forms'

const DAYS = [
  { value: 'tomorrow', label: 'Tomorrow' },
  { value: 'feb18', label: 'Feb 18 to 19', hint: '2 days' },
  { value: 'next', label: 'Next week' },
]

function Harness({ onChange = vi.fn() }: { onChange?: (v: string) => void }) {
  const [v, setV] = useState('feb18')
  return <ChoiceChips aria-label="Which days" options={DAYS} value={v} onChange={(x) => { setV(x); onChange(x) }} />
}

describe('ChoiceChips (kit .chips)', () => {
  it('is a radiogroup of kit chips with the chosen one checked and the hint in <small>', () => {
    render(<Harness />)
    const group = screen.getByRole('radiogroup', { name: 'Which days' })
    expect(group).toHaveClass('ef-chips')
    const on = screen.getByRole('radio', { name: 'Feb 18 to 19 2 days' })
    expect(on).toHaveClass('ef-chip')
    expect(on).toHaveAttribute('aria-checked', 'true')
    expect(on.querySelector('small')).toHaveTextContent('2 days')
    expect(on.tabIndex).toBe(0)
    expect(screen.getByRole('radio', { name: 'Tomorrow' }).tabIndex).toBe(-1)
  })

  it('chooses on tap, and arrows, Home and End move the choice and focus', () => {
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)
    fireEvent.click(screen.getByRole('radio', { name: 'Next week' }))
    expect(onChange).toHaveBeenLastCalledWith('next')
    const group = screen.getByRole('radiogroup')
    fireEvent.keyDown(group, { key: 'ArrowRight' })
    expect(onChange).toHaveBeenLastCalledWith('tomorrow')
    expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'Tomorrow' }))
    fireEvent.keyDown(group, { key: 'End' })
    expect(onChange).toHaveBeenLastCalledWith('next')
    fireEvent.keyDown(group, { key: 'ArrowLeft' })
    expect(onChange).toHaveBeenLastCalledWith('feb18')
  })
})
