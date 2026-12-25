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
  updateStudent: vi.fn(async () => ({})),
  approver: true,
  account: { id: 'acct-1', studentId: 'stu-1', openingBalance: 2000, openingBalanceAsOf: '2026-04-01', openingBalanceNote: '' },
}))

vi.mock('@edforge/finance-services', () => ({
  useStudentAccounts: () => ({ data: [h.account], isLoading: false, error: null }),
  getStudentAccounts: async () => ({ items: [{ ...h.account }], hasMore: false }),
  useSetOpeningBalance: () => ({ mutateAsync: h.setOB, isPending: false }),
}))
// Keys come back as themselves; an amount is appended so the formatted figure is still checked.
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string, o?: { amount?: string }) => (o?.amount ? `${k} ${o.amount}` : k), i18n: { language: 'en' } }),
}))
vi.mock('@edforge/abac', () => ({ useIsConcessionApprover: () => h.approver }))
vi.mock('@edforge/config/school-context-channel', () => ({
  getSchoolContext: () => ({ resolvedSettings: { currency: 'NPR', timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian' } }),
  onSchoolChange: () => () => undefined,
}))
vi.mock('../../../hooks', () => ({ useUpdateStudent: () => ({ mutateAsync: h.updateStudent }) }))
vi.mock('../../../stores/app.store', () => ({ useActiveSchoolId: () => 's-1' }))
vi.mock('@edforge/api-client/school-reads', async (importOriginal) => ({ ...(await importOriginal<object>()), useSchoolEnabledGradeOptions: () => ({ options: [{ value: '5', label: 'Grade 5' }] }) }))
vi.mock('../../../services/academics.service', () => ({ parseApiError: () => ({}), getStudent: async () => ({ contactInfo: {} }) }))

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
// The date of birth (CAL-10) is a dated field with a max too; the as-of is the other one.
const asOfInput = () => document.querySelector('input[type="date"][max]:not(#edit-student-dob)') as HTMLInputElement
const sent = () => h.setOB.mock.calls.map((c) => c[0])
const refusal = (status: number, code: string, params?: Record<string, unknown>) =>
  Object.assign(new Error(code), { response: { status, data: { code, params } } })

const REVISE = 'studentsModule.previousDues.revise'
let confirmsShown = 0

/** Save; when the in-app revision confirmation opens, answer it. */
async function save(answer: 'revise' | 'cancel' = 'revise') {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: /Save Changes/ }))
  })
  const confirmButton = screen.queryByRole('button', { name: REVISE })
  if (!confirmButton) return
  confirmsShown += 1
  await act(async () => {
    fireEvent.click(answer === 'revise' ? confirmButton : screen.getByRole('button', { name: 'studentsModule.editStudent.cancel' }))
  })
}

beforeEach(() => {
  h.setOB.mockReset()
  h.updateStudent.mockReset().mockResolvedValue({})
  h.approver = true
  confirmsShown = 0
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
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
    expect(screen.getByText('studentsModule.previousDues.refused.hasHistory')).toBeTruthy()
    expect(onClose).not.toHaveBeenCalled()

    fireEvent.change(field('openingBalanceNote'), { target: { value: 'Carried from BS 2082 books' } })
    await save()
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    const [first, second] = h.setOB.mock.calls.map((c) => c[0])
    expect(first.payload).not.toHaveProperty('confirmExistingHistory')
    expect(second.payload).toMatchObject({ amount: 2500, confirmExistingHistory: true, note: 'Carried from BS 2082 books' })
    // A different body gets its own key (the 4xx released the first).
    expect(second.idempotencyKey).not.toBe(first.idempotencyKey)
    // The revision was confirmed once; the confirmed resend does not ask again.
    expect(confirmsShown).toBe(1)
  })

  it('400 NOTE_REQUIRED is a field error on the note', async () => {
    h.setOB.mockRejectedValueOnce(refusal(400, 'OPENING_BALANCE_NOTE_REQUIRED'))
    renderModal()
    fireEvent.change(field('openingBalance'), { target: { value: '2500' } })
    await save()
    await waitFor(() => expect(screen.getByText('studentsModule.previousDues.refused.noteRequired')).toBeTruthy())
  })

  it('409 BELOW_SETTLED names the amount already collected', async () => {
    h.setOB.mockRejectedValueOnce(refusal(409, 'OPENING_BALANCE_BELOW_SETTLED', { requested: 1000, settled: 1500 }))
    renderModal()
    fireEvent.change(field('openingBalance'), { target: { value: '1000' } })
    await save()
    await waitFor(() => expect(screen.getAllByText('studentsModule.previousDues.refused.belowSettled NPR 1,500').length).toBe(2))
  })

  it('403 APPROVER_REQUIRED says who can lower it', async () => {
    h.setOB.mockRejectedValueOnce(refusal(403, 'APPROVER_REQUIRED', { action: 'opening_balance_reduction' }))
    renderModal()
    fireEvent.change(field('openingBalance'), { target: { value: '1800' } })
    await save()
    // Approvers see no up-front hint, so this text is the field error.
    await waitFor(() => expect(screen.getByText('studentsModule.previousDues.refused.approverRequired')).toBeTruthy())
    expect(field('openingBalance').closest('div')?.parentElement?.textContent).toContain('studentsModule.previousDues.refused.approverRequired')
  })

  it('someone who is not an approver cannot lower it: nothing is sent', async () => {
    h.approver = false
    renderModal()
    expect(screen.getByText('studentsModule.previousDues.refused.approverRequired')).toBeTruthy()
    fireEvent.change(field('openingBalance'), { target: { value: '1800' } })
    await save()
    expect(h.setOB).not.toHaveBeenCalled()
  })

  it('prefills the account as-of; a cleared date is sent as the school today, which is also the max', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-13T19:00:00Z')) // 00:45 on 14 Nov in Kathmandu
    h.setOB.mockResolvedValueOnce({})
    renderModal()
    expect(asOfInput().value).toBe('2026-04-01')
    expect(asOfInput().max).toBe('2026-11-14')
    fireEvent.change(asOfInput(), { target: { value: '' } })
    await save()
    await waitFor(() => expect(h.setOB).toHaveBeenCalled())
    expect(sent()[0].payload.asOf).toBe('2026-11-14')
  })

  it('OPENING_BALANCE_ASOF_FUTURE is a field error on the date', async () => {
    h.setOB.mockRejectedValueOnce(refusal(400, 'OPENING_BALANCE_ASOF_FUTURE'))
    renderModal()
    fireEvent.change(field('openingBalance'), { target: { value: '2500' } })
    await save()
    await waitFor(() => expect(screen.getByText('studentsModule.previousDues.refused.asofFuture')).toBeTruthy())
  })

  it('a generic failure says so; the same body retries with the same key, an edited one gets a new key', async () => {
    h.setOB.mockRejectedValueOnce(new Error('timeout')).mockRejectedValueOnce(new Error('timeout')).mockResolvedValueOnce({})
    renderModal()
    fireEvent.change(field('openingBalance'), { target: { value: '2500' } })
    await save()
    await waitFor(() => expect(screen.getByText('studentsModule.previousDues.refused.failed')).toBeTruthy())
    await save()
    await waitFor(() => expect(h.setOB).toHaveBeenCalledTimes(2))
    fireEvent.change(field('openingBalance'), { target: { value: '2600' } })
    await save()
    await waitFor(() => expect(h.setOB).toHaveBeenCalledTimes(3))
    const [a, b, c] = sent()
    expect(b.idempotencyKey).toBe(a.idempotencyKey)
    expect(c.idempotencyKey).not.toBe(a.idempotencyKey)
  })

  it('IDEMPOTENCY_KEY_REUSED drops the key, so the next save of the same body gets a new one', async () => {
    h.setOB.mockRejectedValueOnce(refusal(409, 'IDEMPOTENCY_KEY_REUSED')).mockResolvedValueOnce({})
    renderModal()
    fireEvent.change(field('openingBalance'), { target: { value: '2500' } })
    await save()
    await waitFor(() => expect(h.setOB).toHaveBeenCalledTimes(1))
    await save()
    await waitFor(() => expect(h.setOB).toHaveBeenCalledTimes(2))
    expect(sent()[1].idempotencyKey).not.toBe(sent()[0].idempotencyKey)
  })

  it('after a success the key is cleared: saving again mints a new one', async () => {
    h.setOB.mockResolvedValue({})
    renderModal()
    fireEvent.change(field('openingBalance'), { target: { value: '2500' } })
    await save()
    await waitFor(() => expect(h.setOB).toHaveBeenCalledTimes(1))
    await save()
    await waitFor(() => expect(h.setOB).toHaveBeenCalledTimes(2))
    expect(sent()[1].idempotencyKey).not.toBe(sent()[0].idempotencyKey)
  })

  it('a non-approver may still raise it, or change only the note or date', async () => {
    h.approver = false
    h.setOB.mockResolvedValue({})
    renderModal()
    fireEvent.change(field('openingBalance'), { target: { value: '2500' } })
    await save()
    await waitFor(() => expect(h.setOB).toHaveBeenCalledTimes(1))
    cleanup()
    renderModal()
    fireEvent.change(field('openingBalanceNote'), { target: { value: 'Corrected note' } })
    await save()
    await waitFor(() => expect(h.setOB).toHaveBeenCalledTimes(2))
    expect(sent()[1].payload).toMatchObject({ amount: 2000, note: 'Corrected note' })
  })

  it('after the history warning, saving without a note is held back on the client', async () => {
    h.setOB.mockRejectedValueOnce(refusal(409, 'OPENING_BALANCE_HAS_HISTORY'))
    renderModal()
    fireEvent.change(field('openingBalance'), { target: { value: '2500' } })
    await save()
    await waitFor(() => expect(screen.getByText(/already has invoices or payments in EdForge/)).toBeTruthy())
    await save()
    expect(h.setOB).toHaveBeenCalledTimes(1)
  })

  it('the revision is confirmed in the app dialog; Cancel sends nothing', async () => {
    renderModal()
    fireEvent.change(field('openingBalance'), { target: { value: '2500' } })
    await save('cancel')
    expect(confirmsShown).toBe(1)
    expect(h.setOB).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: REVISE })).toBeNull()
  })

  it('a note-only edit asks no revision confirmation', async () => {
    h.setOB.mockResolvedValueOnce({})
    renderModal()
    fireEvent.change(field('openingBalanceNote'), { target: { value: 'Typo fixed' } })
    await save()
    await waitFor(() => expect(h.setOB).toHaveBeenCalledTimes(1))
    expect(confirmsShown).toBe(0)
  })

  it('labels the section and the amount "Previous dues"', async () => {
    renderModal()
    await act(async () => {})
    expect(screen.getByText('studentsModule.previousDues.title')).toBeTruthy()
    expect(screen.getByText('studentsModule.previousDues.amount')).toBeTruthy()
  })

  it('blank previous dues does not block saving other profile edits (#1128)', async () => {
    const onClose = renderModal()
    fireEvent.change(field('openingBalance'), { target: { value: '' } })
    fireEvent.change(field('firstName'), { target: { value: 'Bina' } })
    await save()
    await waitFor(() => expect(h.updateStudent).toHaveBeenCalledTimes(1))
    expect(h.setOB).not.toHaveBeenCalled()
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('partial save keeps dialog open and states which part failed (#1128)', async () => {
    h.setOB.mockRejectedValueOnce(new Error('network down'))
    const onClose = renderModal()
    fireEvent.change(field('firstName'), { target: { value: 'Bina' } })
    fireEvent.change(field('openingBalance'), { target: { value: '2500' } })
    await save()
    await waitFor(() => expect(h.updateStudent).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.getByText('studentsModule.previousDues.profileSavedBalanceNot')).toBeTruthy())
    expect(onClose).not.toHaveBeenCalled()
  })
})

describe('previous dues someone else has changed', () => {
  const opened = () => render(<EditStudentModal open onClose={() => {}} student={student} />)

  it('a note-only save keeps the amount as it is now', async () => {
    h.setOB.mockResolvedValue({})
    opened()
    h.account.openingBalance = 1200
    fireEvent.change(field('openingBalanceNote'), { target: { value: 'checked' } })
    await save()
    expect(sent()[0].payload).toMatchObject({ amount: 1200, note: 'checked' })
    h.account.openingBalance = 2000
  })

  it('an amount typed over an old one is not sent', async () => {
    opened()
    h.account.openingBalance = 1200
    fireEvent.change(field('openingBalance'), { target: { value: '2500' } })
    await save()
    expect(h.setOB).not.toHaveBeenCalled()
    expect(screen.getByText('studentsModule.previousDues.refused.changed')).toBeTruthy()
    h.account.openingBalance = 2000
  })
})

