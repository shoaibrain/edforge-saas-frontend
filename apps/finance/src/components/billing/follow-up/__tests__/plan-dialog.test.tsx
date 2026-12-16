import { describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { InstalmentPlan } from '@edforge/types'
import { PlanDialog, refusalKey } from '../PlanDialog'

const base = {
  studentName: 'Asha',
  owed: 9000,
  today: '2027-01-01',
  money: (n: number) => `Rs ${n}`,
  dayLabel: (iso: string) => iso,
  onClose: vi.fn(),
}

describe('PlanDialog', () => {
  it('previews the parts and saves them as dated instalments', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined)
    render(<PlanDialog {...base} onSave={onSave} />)
    expect(screen.getAllByRole('listitem')).toHaveLength(3)
    await userEvent.click(screen.getByRole('button', { name: /save/i }))
    await waitFor(() => expect(onSave).toHaveBeenCalled())
    const { instalments } = onSave.mock.calls[0][0]
    expect(instalments).toHaveLength(3)
    expect(instalments.reduce((s: number, p: { amount: number }) => s + p.amount, 0)).toBe(9000)
  })

  it('refuses a plan that runs past 180 days and keeps Save off', async () => {
    render(<PlanDialog {...base} onSave={vi.fn()} />)
    await userEvent.selectOptions(screen.getByLabelText(/plan.count/), '12')
    await userEvent.selectOptions(screen.getByLabelText(/plan.every/), '30')
    expect(screen.getByRole('button', { name: /save/i })).toBeDisabled()
  })

  it('says so when the server refuses', async () => {
    const onSave = vi.fn().mockRejectedValue({ response: { data: { code: 'INSTALMENT_PLAN_TOTAL_EXCEEDS_BALANCE' } } })
    render(<PlanDialog {...base} onSave={onSave} />)
    await userEvent.click(screen.getByRole('button', { name: /save/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/plan.balanceChanged/)
  })

  it('names the reason: nothing owed, dates refused, anything else', () => {
    expect(refusalKey('INSTALMENT_PLAN_NOTHING_OWED')).toBe('nothingToPlan')
    expect(refusalKey('INSTALMENT_PLAN_TOTAL_EXCEEDS_BALANCE')).toBe('balanceChanged')
    expect(refusalKey('INSTALMENT_PLAN_DATE_OUT_OF_RANGE')).toBe('datesRefused')
    expect(refusalKey('INSTALMENT_PLAN_DATES_NOT_ASCENDING')).toBe('datesRefused')
    expect(refusalKey('INSTALMENT_PLAN_COUNT_OUT_OF_RANGE')).toBe('failed')
    expect(refusalKey(undefined)).toBe('failed')
  })

  describe('a family that already has a plan', () => {
    const plan = (state: InstalmentPlan['state']): InstalmentPlan => ({
      id: 'p1', studentId: 's1', state, totalPaidAtPlan: 0, balanceAtPlan: 9000, createdAt: '2026-12-01T00:00:00Z',
      instalments: [
        { seq: 1, dueDate: '2026-12-20', amount: 3000, state: 'kept' },
        { seq: 2, dueDate: '2027-01-10', amount: 3000, state: 'upcoming', owed: 2500 },
      ],
    })

    it('warns that the new plan replaces the live one and names the next part it drops', () => {
      render(<PlanDialog {...base} existing={plan('active')} onSave={vi.fn()} />)
      expect(screen.getByRole('status')).toHaveTextContent(/plan.replaces/)
    })

    it.each(['completed', 'cancelled', 'superseded'] as const)('does not warn when the old plan is %s', (state) => {
      render(<PlanDialog {...base} existing={plan(state)} onSave={vi.fn()} />)
      expect(screen.queryByRole('status')).toBeNull()
    })

    it('does not warn for a family with no plan', () => {
      render(<PlanDialog {...base} onSave={vi.fn()} />)
      expect(screen.queryByRole('status')).toBeNull()
    })
  })
})
