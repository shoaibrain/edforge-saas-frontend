/**
 * SetupRow (#756 §6.2, §6.4; boards A1, F1, E1): the overview's "… set up in
 * Settings" row is a button that asks for the account sheet, never a link to
 * a settings page, drawn on the tertiary fill at min 56, radius 16.
 */
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { SetupRow } from '..'

describe('SetupRow', () => {
  it('is a button that opens the account sheet, not a link', () => {
    const open = vi.fn()
    render(<SetupRow label="Fee structures and discount rules are set up in Finance › Setup" onPress={open} />)
    const row = screen.getByRole('button', { name: 'Fee structures and discount rules are set up in Finance › Setup' })
    expect(row.getAttribute('aria-haspopup')).toBe('dialog')
    expect(screen.queryByRole('link')).toBeNull()
    fireEvent.click(row)
    expect(open).toHaveBeenCalledTimes(1)
  })

  it('takes the boards’ anatomy: min 56, radius 16, the tertiary fill and secondary ink', () => {
    render(<SetupRow label="Set up in Settings" onPress={vi.fn()} />)
    const row = screen.getByRole('button')
    expect(row).toHaveClass('min-h-14', 'rounded-2xl', 'px-3.5', 'bg-[rgb(var(--background-tertiary))]')
    expect(screen.getByText('Set up in Settings')).toHaveClass('text-sm', 'text-[rgb(var(--text-secondary))]')
  })
})
