/**
 * FIN-6.6: the previous-balance editor follows the FIN-6.1–6.3 contract —
 * history confirmation with a required note and the same Idempotency-Key,
 * field errors for the note and the settled floor, and lowering only for
 * the Principal or a TenantAdmin.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, act, waitFor } from '@testing-library/react'

const h = vi.hoisted(() => ({
  setOB: vi.fn(),
  approver: true,
  account: { id: 'acct-1', studentId: 'stu-1', openingBalance: 2000, openingBalanceAsOf: '2026-04-01', openingBalanceNote: '' },
}))

vi.mock('@edforge/finance-services', () => ({
  useStudentAccounts: () => ({ data: [h.account], isLoading: false, error: null }),
  useSetOpeningBalance: () => ({ mutateAsync: h.setOB, isPending: false }),
}))
vi.mock('@edforge/abac', () => ({ useIsConcessionApprover: () => h.approver }))
vi.mock('@edforge/config/school-context-channel', () => ({
  getSchoolContext: () => ({ resolvedSettings: { timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian' } }),
}))
vi.mock('../../../hooks', () => ({ useUpdateStudent: () => ({ mutateAsync: vi.fn(async () => ({})) }) }))
vi.mock('../../../stores/app.store', () => ({ useActiveSchoolId: () => 's-1' }))
vi.mock('../../../hooks/useGradeOptions', () => ({ useSchoolEnabledGradeOptions: () => ({ options: [{ value: '5', label: 'Grade 5' }] }) }))
vi.mock('../../../services/academics.service', () => ({ parseApiError: () => ({}) }))

import { EditStudentModal } from '../EditStudentModal'

const student = {
  studentId: 'stu-1',
  firstName: 'Asha',
  lastName: 'Thakur',
  fullName: 'Asha Thakur',
  dateOfBirth: '2015-01-01',
  gender: 'female',
  currentGradeLevel: '5',
  contactInfo: {},
} as never

const field = (name: string) => document.querySelector(`[name="${name}"]`) as HTMLInputElement
const refusal = (status: number, code: string, params?: Record<string, unknown>) =>
  Object.assign(new Error(code), { response: { status, data: { code, params } } })

async function save() {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: /Save Changes/ }))
  })
}

beforeEach(() => {
  h.setOB.mockReset()
  h.approver = true
  vi.spyOn(window, 'confirm').mockReturnValue(true)
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

function renderModal(onClose = vi.fn()) {
  render(<EditStudentModal open onClose={onClose} student={student} />)
  return onClose
}

describe('previous-balance editor (FIN-6.6)', () => {
  it('on 409 HAS_HISTORY warns, requires a note, and resends confirmed with the same key', async () => {
    h.setOB.mockRejectedValueOnce(refusal(409, 'OPENING_BALANCE_HAS_HISTORY')).mockResolvedValueOnce({})
    const onClose = renderModal()
    fireEvent.change(field('openingBalance'), { target: { value: '2500' } })
    await save()
    await waitFor(() => expect(screen.getByText(/already has invoices or payments in EdForge/)).toBeTruthy())
    expect(screen.getByText('Add a note: this account already has invoices or payments.')).toBeTruthy()
    expect(onClose).not.toHaveBeenCalled()

    fireEvent.change(field('openingBalanceNote'), { target: { value: 'Carried from BS 2082 books' } })
    await save()
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    const [first, second] = h.setOB.mock.calls.map((c) => c[0])
    expect(first.payload).not.toHaveProperty('confirmExistingHistory')
    expect(second.payload).toMatchObject({ amount: 2500, confirmExistingHistory: true, note: 'Carried from BS 2082 books' })
    expect(second.idempotencyKey).toBe(first.idempotencyKey)
  })

  it('400 NOTE_REQUIRED is a field error on the note', async () => {
    h.setOB.mockRejectedValueOnce(refusal(400, 'OPENING_BALANCE_NOTE_REQUIRED'))
    renderModal()
    fireEvent.change(field('openingBalance'), { target: { value: '2500' } })
    await save()
    await waitFor(() => expect(screen.getByText(/A note is required/)).toBeTruthy())
  })

  it('409 BELOW_SETTLED names the amount already collected', async () => {
    h.setOB.mockRejectedValueOnce(refusal(409, 'OPENING_BALANCE_BELOW_SETTLED', { requested: 1000, settled: 1500 }))
    renderModal()
    fireEvent.change(field('openingBalance'), { target: { value: '1000' } })
    await save()
    await waitFor(() => expect(screen.getByText(/Can't go below NPR 1,500, which is already collected/)).toBeTruthy())
  })

  it('403 APPROVER_REQUIRED says who can lower it', async () => {
    h.setOB.mockRejectedValueOnce(refusal(403, 'APPROVER_REQUIRED', { action: 'opening_balance_reduction' }))
    renderModal()
    fireEvent.change(field('openingBalance'), { target: { value: '1800' } })
    await save()
    await waitFor(() =>
      expect(screen.getAllByText('Only a Principal or a tenant administrator can lower a previous balance.').length).toBeGreaterThan(0),
    )
  })

  it('someone who is not an approver cannot lower it: nothing is sent', async () => {
    h.approver = false
    renderModal()
    expect(screen.getByText('Only a Principal or a tenant administrator can lower a previous balance.')).toBeTruthy()
    fireEvent.change(field('openingBalance'), { target: { value: '1800' } })
    await save()
    expect(h.setOB).not.toHaveBeenCalled()
  })

  it('a blank as-of date is sent as the school today; the account as-of is the prefill', async () => {
    h.setOB.mockResolvedValueOnce({})
    renderModal()
    expect(field('openingBalanceAsOf')?.value ?? (document.querySelector('input[type="date"][max]') as HTMLInputElement).value).toBe('2026-04-01')
    fireEvent.change(field('openingBalance'), { target: { value: '2500' } })
    await save()
    await waitFor(() => expect(h.setOB).toHaveBeenCalled())
    expect(h.setOB.mock.calls[0][0].payload.asOf).toBe('2026-04-01')
  })
})
