/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AxiosError, type AxiosResponse } from 'axios'
import type * as UI from '@edforge/ui'

const user = vi.hoisted(() => ({ current: { id: 'u-1', globalRole: 'User', assignments: { 'sch-1': 'Principal' } as Record<string, string> } }))
const flags = vi.hoisted(() => ({ acadTransferCertificate: true }))
const api = vi.hoisted(() => ({ withdrawStudent: vi.fn() }))

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn(), useParams: () => ({ studentId: 'stu-1' }) }))
vi.mock('@edforge/abac', async () => {
  const { createContext } = await import('react')
  return { ABACContext: createContext(null), useAcadFlag: (k: keyof typeof flags) => flags[k] ?? false }
})
vi.mock('@edforge/ui', async (importOriginal) => {
  const ui = await importOriginal<typeof UI>()
  return { ...ui, DateInput: ({ label, value, onChange }: { label?: string; value: string; onChange: (v: string) => void }) => <ui.Input aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} /> }
})
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('../../../stores/app.store', () => ({ useActiveSchoolId: () => 'sch-1' }))
vi.mock('../../../hooks/useSchool', () => ({
  useCurrentAcademicYear: () => ({ isLoading: false, data: { yearId: 'y83' } }),
  useSchoolProfile: () => ({ isLoading: false, data: { name: 'Scoggins Secondary School' } }),
}))
vi.mock('../../../hooks/useStudents', () => ({
  useStudentAtSchool: () => ({
    isLoading: false,
    isError: false,
    data: { studentId: 'stu-1', firstName: 'Prabin', lastName: 'Shrestha', fullName: 'Prabin Shrestha', dateOfBirth: '2013-07-28', studentNumber: 'SR 1057', currentGradeLevel: '7' },
  }),
}))
vi.mock('../../../services/academics.service', () => ({ withdrawStudent: (...a: unknown[]) => api.withdrawStudent(...a) }))

import { LeavingPage } from '../LeavingPage'
import { ABACContext } from '@edforge/abac'

const wrap = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ABACContext.Provider value={{ user: user.current } as never}>
        <LeavingPage />
      </ABACContext.Provider>
    </QueryClientProvider>,
  )

const dues = () =>
  new AxiosError('Conflict', 'ERR_BAD_REQUEST', undefined, undefined, {
    status: 409,
    data: { statusCode: 409, code: 'TRANSFER_CERTIFICATE_DUES_OUTSTANDING', message: 'fees', meta: { checked: true, balance: 12400 } },
  } as AxiosResponse)

beforeEach(() => {
  vi.clearAllMocks()
  flags.acadTransferCertificate = true
  user.current = { id: 'u-1', globalRole: 'User', assignments: { 'sch-1': 'Principal' } }
  api.withdrawStudent.mockResolvedValue(undefined)
})

describe('LeavingPage', () => {
  it('shows the certificate beside the form and sends the leaving with its number', async () => {
    wrap()
    expect(await screen.findByRole('img', { name: /Transfer certificate for Prabin Shrestha/ })).toBeInTheDocument()
    await userEvent.type(screen.getByRole('textbox', { name: /Number/ }), 'TC-2083-041')
    await userEvent.click(screen.getByRole('button', { name: 'Mark Prabin as left' }))
    await waitFor(() => expect(api.withdrawStudent).toHaveBeenCalledTimes(1))
    const [schoolId, yearId, studentId, body] = api.withdrawStudent.mock.calls[0]
    expect([schoolId, yearId, studentId]).toEqual(['sch-1', 'y83', 'stu-1'])
    expect(body).toMatchObject({ reason: 'Moving to another school', exitWithdrawTypeDescriptor: 'uri://ed-fi.org/ExitWithdrawTypeDescriptor#TransferredToOtherSchool', transferCertificate: { transferCertificateNumber: 'TC-2083-041' } })
    expect(await screen.findByText("This student isn't here any more")).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Print certificate' })).toBeInTheDocument()
  })

  it('names the amount owed and asks a leader for a reason before sending again', async () => {
    api.withdrawStudent.mockRejectedValueOnce(dues())
    wrap()
    await userEvent.type(await screen.findByRole('textbox', { name: /Number/ }), 'TC-2083-041')
    await userEvent.click(screen.getByRole('button', { name: 'Mark Prabin as left' }))
    expect(await screen.findByText(/The family owes/)).toBeInTheDocument()
    expect(screen.getByText('Fees owed are never printed on the certificate.')).toBeInTheDocument()
    const go = screen.getByRole('button', { name: 'Mark Prabin as left' })
    expect(go).toBeDisabled()
    await userEvent.type(screen.getByLabelText(/Why give it before the fees are paid/), 'Family agreed to pay by 15 Poush')
    expect(go).toBeEnabled()
    await userEvent.click(go)
    await waitFor(() => expect(api.withdrawStudent).toHaveBeenCalledTimes(2))
    expect(api.withdrawStudent.mock.calls[1][3].transferCertificate).toMatchObject({ duesOverrideReason: 'Family agreed to pay by 15 Poush' })
  })

  it('says what changes, with no certificate, while the switch is off', async () => {
    flags.acadTransferCertificate = false
    wrap()
    expect(await screen.findByText('What changes')).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: /Transfer certificate/ })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Mark Prabin as left' }))
    await waitFor(() => expect(api.withdrawStudent).toHaveBeenCalled())
    expect(api.withdrawStudent.mock.calls[0][3].transferCertificate).toBeUndefined()
  })

  it('keeps a teacher out', async () => {
    user.current = { id: 'u-2', globalRole: 'User', assignments: { 'sch-1': 'Teacher' } }
    wrap()
    expect(await screen.findByText('Only leaders record a student leaving')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Mark Prabin as left' })).toBeNull()
  })
})
