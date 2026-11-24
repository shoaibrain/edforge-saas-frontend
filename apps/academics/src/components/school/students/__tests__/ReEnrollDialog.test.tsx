/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AxiosError, type AxiosResponse } from 'axios'
import { toast } from 'sonner'
import type * as UI from '@edforge/ui'
import { useAcademicsI18n } from '../../../../lib/i18n'
import { ReEnrollDialog } from '../ReEnrollDialog'

const apiPost = vi.fn()
vi.mock('../../../../lib/api', () => ({ api: {}, apiGet: vi.fn(), apiPost: (...a: unknown[]) => apiPost(...a), apiPatch: vi.fn(), apiDelete: vi.fn() }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), info: vi.fn(), error: vi.fn() } }))
vi.mock('@edforge/ui', async (importOriginal) => {
  const ui = await importOriginal<typeof UI>()
  return { ...ui, DateInput: ({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) => <ui.Input aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} /> }
})

const envelope = (status: number, data: Record<string, unknown>) =>
  new AxiosError('Refused', 'ERR_BAD_REQUEST', undefined, undefined, { status, data: { statusCode: status, timestamp: '2026-11-24T00:00:00Z', ...data } } as AxiosResponse)

const URL = '/academics/schools/sch-1/years/y83/students/old/re-enroll'
const onDone = vi.fn()

function Harness() {
  const { t } = useAcademicsI18n()
  return (
    <ReEnrollDialog
      studentId="old"
      name="Asha Rai"
      schoolId="sch-1"
      year={{ yearId: 'y83', name: '2083' }}
      grades={['4', '5']}
      grade="5"
      startDate="2026-11-18"
      today="2026-11-18"
      calendarSystem="gregorian"
      t={t}
      onClose={vi.fn()}
      onDone={onDone}
    />
  )
}

function open() {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
  render(<QueryClientProvider client={client}><Harness /></QueryClientProvider>)
}

beforeEach(() => {
  apiPost.mockReset()
  onDone.mockReset()
  vi.mocked(toast.success).mockReset()
})

describe('ReEnrollDialog', () => {
  it('re-enrolls the returning student on the old record for this year', async () => {
    apiPost.mockResolvedValue({ enrollmentId: 'e9', studentId: 'old' })
    open()
    expect(screen.getByRole('dialog', { name: 'Re-enroll Asha Rai' })).toHaveTextContent('They come back on their old record for 2083')
    await userEvent.type(screen.getByRole('textbox', { name: /Where they studied meanwhile/ }), 'Bal Batika')
    await userEvent.click(screen.getByRole('button', { name: 'Re-enroll' }))
    expect(apiPost).toHaveBeenCalledWith(URL, { gradeLevel: '5', entryDate: '2026-11-18', enrollmentType: 'returning', previousSchoolName: 'Bal Batika' })
    await waitFor(() => expect(onDone).toHaveBeenCalledWith('old'))
    expect(toast.success).toHaveBeenCalledWith('Asha Rai is back in Grade 5 for 2083.')
  })

  it('says why when the student already has an enrollment this year', async () => {
    apiPost.mockRejectedValue(envelope(409, { code: 'REENROLL_SAME_YEAR', message: 'The student already has a withdrawn enrollment at this school for this academic year', meta: { status: 'withdrawn' } }))
    open()
    await userEvent.click(screen.getByRole('button', { name: 'Re-enroll' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('This student already has an enrollment at this school for this year.')
    expect(onDone).not.toHaveBeenCalled()
  })

  it('says why when the student never left', async () => {
    apiPost.mockRejectedValue(envelope(409, { code: 'STUDENT_NOT_LEFT', message: 'Only a student who left can be re-enrolled; this student is active.', meta: { status: 'active' } }))
    open()
    await userEvent.click(screen.getByRole('button', { name: 'Re-enroll' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Only a student who left can be re-enrolled. This student is still at the school.')
  })
})
