import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { JobChip } from '../JobChip'

describe('JobChip', () => {
  it('opens the job it names as a link', () => {
    render(<JobChip href="/finance/payments/new" icon={<svg data-testid="glyph" />}>Take a payment</JobChip>)
    const link = screen.getByRole('link', { name: 'Take a payment' })
    expect(link.getAttribute('href')).toBe('/finance/payments/new')
    expect(screen.getByTestId('glyph')).toBeTruthy()
  })

  it('is a button when it has no address', () => {
    const onSelect = vi.fn()
    render(<JobChip onSelect={onSelect} icon={<svg />}>Message parents</JobChip>)
    fireEvent.click(screen.getByRole('button', { name: 'Message parents' }))
    expect(onSelect).toHaveBeenCalledOnce()
  })

  it('takes the 44px touch size', () => {
    render(<JobChip onSelect={() => {}} icon={<svg />}>Admit a student</JobChip>)
    expect(screen.getByRole('button').className).toContain('touch:h-11')
  })
})
