/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AxiosError, type AxiosResponse } from 'axios'
import { toast } from 'sonner'
import { useAcademicsI18n } from '../../../../lib/i18n'
import { TestRecordDialog } from '../TestRecordDialog'

const apiPut = vi.fn()
vi.mock('../../../../lib/api', () => ({ api: {}, apiGet: vi.fn(), apiPost: vi.fn(), apiPut: (...a: unknown[]) => apiPut(...a), apiPatch: vi.fn(), apiDelete: vi.fn() }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), info: vi.fn(), error: vi.fn() } }))

const envelope = (status: number, data: Record<string, unknown>) =>
  new AxiosError('Refused', 'ERR_BAD_REQUEST', undefined, undefined, { status, data: { statusCode: status, timestamp: '2026-11-24T00:00:00Z', ...data } } as AxiosResponse)

const onClose = vi.fn()

function Harness({ isTestRecord }: { isTestRecord: boolean }) {
  const { t } = useAcademicsI18n()
  return <TestRecordDialog studentId="stu-1" name="Sample Student" isTestRecord={isTestRecord} schoolId="sch-1" t={t} onClose={onClose} />
}

function open(isTestRecord = false) {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
  render(<QueryClientProvider client={client}><Harness isTestRecord={isTestRecord} /></QueryClientProvider>)
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('TestRecordDialog', () => {
  it('explains what a test record is and marks one, with the reason', async () => {
    apiPut.mockResolvedValue({ studentId: 'stu-1', isTestRecord: true })
    open()
    expect(screen.getByRole('dialog', { name: 'Mark Sample Student as a test record?' })).toHaveTextContent(
      'A test record is left out of enrolled counts and official reports; the record and its history stay as they are.',
    )
    await userEvent.type(screen.getByRole('textbox', { name: /Why/ }), 'Sample data from setup')
    await userEvent.click(screen.getByRole('button', { name: 'Mark as test record' }))
    expect(apiPut).toHaveBeenCalledWith('/academics/students/stu-1/test-record', { schoolId: 'sch-1', isTestRecord: true, reason: 'Sample data from setup' })
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(toast.success).toHaveBeenCalledWith("Sample Student is a test record now. It's left out of counts.")
  })

  it('counts a test record again', async () => {
    apiPut.mockResolvedValue({ studentId: 'stu-1' })
    open(true)
    expect(screen.getByRole('dialog', { name: 'Count Sample Student again?' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Count again' }))
    expect(apiPut).toHaveBeenCalledWith('/academics/students/stu-1/test-record', { schoolId: 'sch-1', isTestRecord: false })
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Sample Student counts again.'))
  })

  it('says so in place when marking is turned off on the server', async () => {
    apiPut.mockRejectedValue(envelope(409, { code: 'TEST_RECORDS_DISABLED', message: 'Marking test records is not turned on for this tenant (POL-A6)', meta: { flag: 'acadTestRecords' } }))
    open()
    await userEvent.click(screen.getByRole('button', { name: 'Mark as test record' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Marking test records is not turned on for this school yet.')
    expect(onClose).not.toHaveBeenCalled()
  })

  it('says only school-wide staff can mark one', async () => {
    apiPut.mockRejectedValue(envelope(403, { code: 'TEST_RECORD_SCHOOL_ONLY', message: 'Test records are marked by school leaders', meta: { schoolId: 'sch-1' } }))
    open()
    await userEvent.click(screen.getByRole('button', { name: 'Mark as test record' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Only school-wide staff can mark test records.')
  })

  it('a record that changed meanwhile reloads and closes', async () => {
    apiPut.mockRejectedValue(envelope(409, { code: 'STUDENT_CHANGED', message: 'The student record changed meanwhile; read it again and retry', meta: { studentId: 'stu-1' } }))
    open()
    await userEvent.click(screen.getByRole('button', { name: 'Mark as test record' }))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(toast.info).toHaveBeenCalledWith('The record changed while you were working. It has been reloaded; check it and try again.', { id: 'version-conflict' })
  })
})
