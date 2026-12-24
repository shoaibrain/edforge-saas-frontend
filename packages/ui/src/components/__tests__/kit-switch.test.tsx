import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Switch } from '../forms'

describe('Switch (kit .ae-sw)', () => {
  it('is one role=switch button drawn by the theme, with its thumb inside', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<Switch checked={false} onChange={onChange} label="All day" />)
    const sw = screen.getByRole('switch', { name: 'All day' })
    expect(sw).toHaveClass('ef-switch')
    expect(sw).toHaveAttribute('aria-checked', 'false')
    expect(sw.querySelector('i[aria-hidden="true"]')).not.toBeNull()
    await user.click(sw)
    expect(onChange).toHaveBeenCalledWith(true)
  })

  it('takes no size: the kit draws one switch', () => {
    render(<Switch checked size="sm" aria-label="Show earlier" />)
    const sw = screen.getByRole('switch', { name: 'Show earlier' })
    expect(sw.className).toBe('ef-switch')
    expect(sw).not.toHaveAttribute('size')
  })
})
