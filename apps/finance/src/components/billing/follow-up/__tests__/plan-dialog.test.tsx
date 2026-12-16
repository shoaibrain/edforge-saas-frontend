import { describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { PlanDialog } from '../PlanDialog'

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
    expect(await screen.findByRole('alert')).toHaveTextContent(/plan.nothingToPlan/)
  })
})
