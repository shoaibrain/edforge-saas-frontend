/**
 * Design review (Academics, live): clearing a student's middle name showed
 * "Student updated" but kept the old name, because the cleared field was sent
 * as undefined and dropped from the PATCH. It is now sent as '' so the server
 * removes it.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, act, waitFor } from '@testing-library/react'

const h = vi.hoisted(() => ({ update: vi.fn(async () => ({})) }))

vi.mock('@edforge/finance-services', () => ({
  useStudentAccounts: () => ({ data: [], isLoading: false, error: null }),
  useSetOpeningBalance: () => ({ mutateAsync: vi.fn(), isPending: false }),
}))
vi.mock('@edforge/abac', () => ({ useIsConcessionApprover: () => true }))
vi.mock('@edforge/config/school-context-channel', () => ({
  getSchoolContext: () => ({ resolvedSettings: { timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian', currency: 'NPR' } }),
  onSchoolChange: () => () => undefined,
}))
vi.mock('../../../hooks', () => ({ useUpdateStudent: () => ({ mutateAsync: h.update }) }))
vi.mock('../../../stores/app.store', () => ({ useActiveSchoolId: () => 's-1' }))
vi.mock('@edforge/api-client/school-reads', async (importOriginal) => ({ ...(await importOriginal<object>()), useSchoolEnabledGradeOptions: () => ({ options: [{ value: '5', label: 'Grade 5' }] }) }))
vi.mock('../../../services/academics.service', () => ({ parseApiError: () => ({}), getStudent: async () => ({ contactInfo: {} }) }))

import { EditStudentModal } from '../EditStudentModal'

const student = {
  studentId: 'stu-1',
  firstName: 'Asha',
  middleName: 'Kumari',
  lastName: 'Thakur',
  fullName: 'Asha Kumari Thakur',
  dateOfBirth: '2015-01-01',
  gender: 'female',
  currentGradeLevel: '5',
  contactInfo: {},
} as never

const field = (name: string) => document.querySelector(`[name="${name}"]`) as HTMLInputElement

afterEach(() => {
  cleanup()
  h.update.mockClear()
})

describe('Edit student: clearing the middle name', () => {
  it("sends '' so the server removes it", async () => {
    render(<EditStudentModal open onClose={vi.fn()} student={student} />)
    fireEvent.change(field('middleName'), { target: { value: '' } })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Save Changes/ }))
    })
    await waitFor(() => expect(h.update).toHaveBeenCalledTimes(1))
    const call = (h.update.mock.calls[0] as unknown as [{ data: { middleName?: string } }])[0]
    expect(call.data).toHaveProperty('middleName', '')
  })

  it('keeps a middle name that was only trimmed', async () => {
    render(<EditStudentModal open onClose={vi.fn()} student={student} />)
    fireEvent.change(field('middleName'), { target: { value: ' Devi ' } })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Save Changes/ }))
    })
    await waitFor(() => expect(h.update).toHaveBeenCalledTimes(1))
    const call = (h.update.mock.calls[0] as unknown as [{ data: { middleName?: string } }])[0]
    expect(call.data.middleName).toBe('Devi')
  })

  it('sends no middle name for a student who never had one', async () => {
    const noMiddle = { ...(student as object), middleName: undefined, fullName: 'Asha Thakur' } as never
    render(<EditStudentModal open onClose={vi.fn()} student={noMiddle} />)
    fireEvent.change(field('firstName'), { target: { value: 'Asmita' } })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Save Changes/ }))
    })
    await waitFor(() => expect(h.update).toHaveBeenCalledTimes(1))
    const call = (h.update.mock.calls[0] as unknown as [{ data: { middleName?: string } }])[0]
    expect(call.data.middleName).toBeUndefined()
  })
})
