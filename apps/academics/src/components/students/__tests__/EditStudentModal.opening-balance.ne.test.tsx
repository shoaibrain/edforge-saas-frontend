/**
 * #473: the previous-dues refusals in Edit Student read in the person's
 * language. Under ne, the floor already collected is said in Nepali, with the
 * amount in Nepali digits, in both the field error and the form alert.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, act, waitFor } from '@testing-library/react'
import { initI18n } from '@edforge/i18n'

const h = vi.hoisted(() => ({
  setOB: vi.fn(),
  account: { id: 'acct-1', studentId: 'stu-1', openingBalance: 2000, openingBalanceAsOf: '2026-04-01', openingBalanceNote: '' },
}))

vi.mock('@edforge/finance-services', () => ({
  useStudentAccounts: () => ({ data: [h.account], isLoading: false, error: null }),
  getStudentAccounts: async () => ({ items: [{ ...h.account }], hasMore: false }),
  useSetOpeningBalance: () => ({ mutateAsync: h.setOB, isPending: false }),
}))
vi.mock('@edforge/abac', () => ({ useIsConcessionApprover: () => true }))
vi.mock('@edforge/config/school-context-channel', () => ({
  getSchoolContext: () => ({ resolvedSettings: { timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian', currency: 'NPR' } }),
  onSchoolChange: () => () => undefined,
}))
vi.mock('../../../hooks', () => ({ useUpdateStudent: () => ({ mutateAsync: vi.fn(async () => ({})) }) }))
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
const refusal = (status: number, code: string, params?: Record<string, unknown>) =>
  Object.assign(new Error(code), { response: { status, data: { code, params } } })

async function saveAndRevise(revise: string) {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: /Save Changes/ }))
  })
  const confirm = await screen.findByRole('button', { name: revise })
  await act(async () => {
    fireEvent.click(confirm)
  })
}

beforeEach(() => h.setOB.mockReset())
afterEach(async () => {
  cleanup()
  await initI18n().changeLanguage('en')
})

describe('previous-dues refusal in Nepali (#473)', () => {
  it('409 BELOW_SETTLED is Nepali in the field error and the form alert, with Nepali digits', async () => {
    await initI18n().changeLanguage('ne')
    h.setOB.mockRejectedValueOnce(refusal(409, 'OPENING_BALANCE_BELOW_SETTLED', { requested: 1000, settled: 1500 }))
    render(<EditStudentModal open onClose={vi.fn()} student={student} />)
    fireEvent.change(field('openingBalance'), { target: { value: '1000' } })
    await saveAndRevise('परिमार्जन गर्नुहोस्')

    // The field error and the form alert both say it.
    await waitFor(() => expect(screen.getAllByText(/भन्दा तल जान सकिँदैन, त्यो असुल भइसकेको छ।/)).toHaveLength(2))
    for (const message of screen.getAllByText(/भन्दा तल जान सकिँदैन/)) {
      expect(message).toHaveTextContent('१,५००')
      expect(message.textContent).not.toMatch(/[0-9]|Can't go below/)
    }
  })

  it('reads the same refusal in English under en', async () => {
    h.setOB.mockRejectedValueOnce(refusal(409, 'OPENING_BALANCE_BELOW_SETTLED', { requested: 1000, settled: 1500 }))
    render(<EditStudentModal open onClose={vi.fn()} student={student} />)
    fireEvent.change(field('openingBalance'), { target: { value: '1000' } })
    await saveAndRevise('Revise')

    await waitFor(() => expect(screen.getAllByText("Can't go below NPR 1,500, which is already collected. Void or refund those payments first.")).toHaveLength(2))
  })
})
