/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AxiosError, type AxiosResponse } from 'axios'
import type * as UI from '@edforge/ui'
import type { StudentResponseDto } from '@aibrains/shared-types'
import { useAcademicsI18n } from '../../../../lib/i18n'
import { StudentActionDialog } from '../StudentActionDialog'
import type { StudentAction } from '../StudentQuickLook'

const apiPost = vi.fn()
let flags: Record<string, boolean> = {}
vi.mock('../../../../lib/api', () => ({ api: {}, apiGet: vi.fn(), apiPost: (...a: unknown[]) => apiPost(...a), apiPatch: vi.fn(), apiDelete: vi.fn() }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), info: vi.fn(), error: vi.fn() } }))
vi.mock('@edforge/abac', () => ({ useAcadFlag: (flag: string) => flags[flag] ?? false }))
vi.mock('@edforge/ui', async (importOriginal) => {
  const ui = await importOriginal<typeof UI>()
  return { ...ui, DateInput: ({ label, value, onChange }: { label?: string; value: string; onChange: (v: string) => void }) => <ui.Input aria-label={label ?? 'Last day'} value={value} onChange={(e) => onChange(e.target.value)} /> }
})

const envelope = (status: number, data: Record<string, unknown>) =>
  new AxiosError('Refused', 'ERR_BAD_REQUEST', undefined, undefined, { status, data: { statusCode: status, timestamp: '2026-11-24T00:00:00Z', ...data } } as AxiosResponse)

const URL = '/academics/schools/sch-1/years/y83/students/st-1/withdraw'
const onClose = vi.fn()
const student = { studentId: 'st-1', firstName: 'Asha', lastName: 'Rai', fullName: 'Asha Rai', currentGradeLevel: '5' } as StudentResponseDto

function Harness({ action }: { action: StudentAction }) {
  const { t } = useAcademicsI18n()
  return <StudentActionDialog action={action} student={student} schoolId="sch-1" yearId="y83" today="2026-11-20" calendarSystem="gregorian" grades={['5', '6']} t={t} onClose={onClose} />
}

function open(action: StudentAction = 'withdraw') {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
  render(<QueryClientProvider client={client}><Harness action={action} /></QueryClientProvider>)
  return screen.getByRole('dialog')
}

beforeEach(() => {
  flags = {}
  apiPost.mockReset()
  onClose.mockReset()
})

describe('StudentActionDialog transfer certificate', () => {
  it('has no certificate fields while acadTransferCertificate is off, and sends none', async () => {
    apiPost.mockResolvedValue(undefined)
    const dialog = open()
    expect(within(dialog).queryByText('Transfer certificate (optional)')).not.toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Moved away' }))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Withdraw' }))
    await waitFor(() => expect(apiPost).toHaveBeenCalled())
    expect(apiPost.mock.calls[0][1]).not.toHaveProperty('transferCertificate')
    expect(onClose).toHaveBeenCalled()
  })

  it('records the certificate number and issue date on a transfer out when the flag is on', async () => {
    flags = { acadTransferCertificate: true }
    apiPost.mockResolvedValue(undefined)
    const dialog = open('transfer_out')
    expect(within(dialog).getByText('Transfer certificate (optional)')).toBeInTheDocument()
    await userEvent.type(within(dialog).getByPlaceholderText('School name and town'), 'Cedar Hill, Ridgeton')
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Certificate number' }), ' TC-2083-014 ')
    const issued = within(dialog).getByRole('textbox', { name: 'Issued on' })
    await userEvent.clear(issued)
    await userEvent.type(issued, '2026-11-19')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Transfer out' }))
    await waitFor(() => expect(apiPost).toHaveBeenCalled())
    expect(apiPost).toHaveBeenCalledWith(URL, expect.objectContaining({
      exitWithdrawTypeDescriptor: 'uri://ed-fi.org/ExitWithdrawTypeDescriptor#TransferredToOtherSchool',
      transferCertificate: { transferCertificateNumber: 'TC-2083-014', issueDate: '2026-11-19' },
    }))
  })

  it.each([
    [{ code: 'TRANSFER_CERTIFICATE_DISABLED', message: 'off', meta: { flag: 'acadTransferCertificate' } }, 409, 'Transfer certificates are not turned on for this school yet. Leave the certificate number empty to continue.'],
    [{ code: 'TRANSFER_CERTIFICATE_NUMBER_TAKEN', message: 'taken', meta: { transferCertificateNumber: 'TC-1' } }, 409, 'Another student at this school holds this transfer certificate number.'],
  ])('keeps the dialog open and says why when the server refuses (%o)', async (body, status, text) => {
    flags = { acadTransferCertificate: true }
    apiPost.mockRejectedValue(envelope(status, body))
    const dialog = open()
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Moved away' }))
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Certificate number' }), 'TC-1')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Withdraw' }))
    expect(await screen.findByText(text)).toBeInTheDocument()
    expect(onClose).not.toHaveBeenCalled()
  })
})
