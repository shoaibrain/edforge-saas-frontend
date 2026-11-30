import { describe, expect, it } from 'vitest'
import { METHOD_CHIP, financeStatusTone, statusPillClass } from '../finance-status'

describe('one finance status map', () => {
  it('reads overdue as danger on every screen', () => {
    expect(financeStatusTone('overdue')).toBe('danger')
    expect(statusPillClass('overdue')).toContain('--state-danger-fg')
  })

  it('maps invoices and payments the same way as the status chip', () => {
    expect(financeStatusTone('paid')).toBe('success')
    expect(financeStatusTone('Partially Paid')).toBe('warning')
    expect(financeStatusTone('completed')).toBe('success')
    expect(financeStatusTone('refunded')).toBe('warning')
    expect(financeStatusTone('something new')).toBe('neutral')
  })

  it('keeps payment methods as words, not colours', () => {
    expect(METHOD_CHIP).not.toMatch(/crayon/)
    expect(statusPillClass('issued')).not.toMatch(/crayon/)
  })
})
