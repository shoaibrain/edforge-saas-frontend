/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AxiosError, type AxiosResponse } from 'axios'
import { toast } from 'sonner'
import { useAcademicsI18n } from '../../../../lib/i18n'
import { MergePreviewDialog, type MergeStudent } from '../MergePreviewDialog'

const apiPost = vi.fn()
let mergeOn = false
vi.mock('../../../../lib/api', () => ({ api: {}, apiGet: vi.fn(), apiPost: (...a: unknown[]) => apiPost(...a), apiPatch: vi.fn(), apiDelete: vi.fn() }))
vi.mock('@edforge/abac', async () => ({ ...(await vi.importActual<object>('@edforge/abac')), useAcadFlag: (flag: string) => flag === 'acadStudentMerge' && mergeOn }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), info: vi.fn(), error: vi.fn() } }))

const CONFIRM = "I checked that Priya Adhikari · S-257 and Priya Adhikari · S-267 are the same child. Priya Adhikari · S-257 becomes an inactive record that points to Priya Adhikari · S-267, and a merge can't be undone."

const envelope = (status: number, data: Record<string, unknown>) =>
  new AxiosError('Refused', 'ERR_BAD_REQUEST', undefined, undefined, { status, data: { statusCode: status, timestamp: '2026-11-24T00:00:00Z', ...data } } as AxiosResponse)

const OLD: MergeStudent = { studentId: 'old', firstName: 'Priya', lastName: 'Adhikari', studentNumber: 'S-257', currentGradeLevel: '6', status: 'withdrawn' }
const NEW: MergeStudent = { studentId: 'new', firstName: 'Priya', lastName: 'Adhikari', studentNumber: 'S-267', currentGradeLevel: '6', status: 'active' }
const PLAN = {
  survivorStudentId: 'new',
  duplicateStudentId: 'old',
  dryRun: true,
  moved: { ENROLLMENT: 2, SEC_ENROLL: 3, GRADE: 1, SECTION_ATTENDANCE: 40 },
  guardiansAdded: 1,
  survivorStatus: 'active',
}
const onClose = vi.fn()

function Harness() {
  const { t } = useAcademicsI18n()
  return <MergePreviewDialog students={[OLD, NEW]} keep="new" schoolId="sch-1" t={t} onClose={onClose} />
}

function open() {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
  render(<QueryClientProvider client={client}><Harness /></QueryClientProvider>)
}

async function preview() {
  await userEvent.click(screen.getByRole('button', { name: 'Preview merge' }))
}

beforeEach(() => {
  apiPost.mockReset()
  onClose.mockReset()
  vi.mocked(toast.success).mockReset()
  vi.mocked(toast.info).mockReset()
  mergeOn = false
})

describe('MergePreviewDialog', () => {
  it('previews with a dry run and, while merging is off, shows the plan without a Merge button', async () => {
    apiPost.mockResolvedValue(PLAN)
    open()
    expect(screen.getByRole('radio', { name: /Priya Adhikari · S-267/ })).toBeChecked()
    await preview()
    expect(apiPost).toHaveBeenCalledWith('/academics/students/new/merge', { schoolId: 'sch-1', duplicateStudentId: 'old', dryRun: true })
    const plan = await screen.findByRole('list', { name: 'What the merge does' })
    expect(within(plan).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Moves to Priya Adhikari · S-267: 2 school years',
      'Moves to Priya Adhikari · S-267: 3 classroom places',
      'Moves to Priya Adhikari · S-267: 1 mark',
      'Moves to Priya Adhikari · S-267: 40 attendance records',
      '1 guardian added to Priya Adhikari · S-267Without portal access: give it again from the Family tab.',
      'Priya Adhikari · S-267 stays Active',
      'Priya Adhikari · S-257 is kept as a merged record that points to Priya Adhikari · S-267',
    ])
    expect(screen.getByText('Merging is not turned on for this school yet. This preview shows what it would do; nothing has changed.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Merge records' })).not.toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  })

  it('keeps the other record when picked, and sends the reason', async () => {
    apiPost.mockResolvedValue({ ...PLAN, survivorStudentId: 'old', duplicateStudentId: 'new' })
    open()
    await userEvent.click(screen.getByRole('radio', { name: /Priya Adhikari · S-257/ }))
    await userEvent.type(screen.getByRole('textbox', { name: /Why they are the same child/ }), 'Same birth certificate')
    await preview()
    expect(apiPost).toHaveBeenCalledWith('/academics/students/old/merge', { schoolId: 'sch-1', duplicateStudentId: 'new', reason: 'Same birth certificate', dryRun: true })
    expect(await screen.findByText('Priya Adhikari · S-257 becomes Active')).toBeInTheDocument()
  })

  it('with merging on, Merge waits for a confirm that says what happens to the other record, then merges for real', async () => {
    mergeOn = true
    apiPost.mockResolvedValueOnce(PLAN).mockResolvedValueOnce({ ...PLAN, dryRun: false })
    open()
    await preview()
    const merge = await screen.findByRole('button', { name: 'Merge records' })
    expect(merge).toBeDisabled()
    await userEvent.click(screen.getByRole('checkbox', { name: CONFIRM }))
    await userEvent.click(merge)
    expect(apiPost).toHaveBeenLastCalledWith('/academics/students/new/merge', { schoolId: 'sch-1', duplicateStudentId: 'old', dryRun: false })
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(toast.success).toHaveBeenCalledWith('Records merged. Priya Adhikari · S-257 now points to Priya Adhikari · S-267.')
  })

  it('a dry run the server refuses says why, with no retry', async () => {
    apiPost.mockRejectedValue(envelope(409, { code: 'MERGE_CONFLICT', message: 'Some rows would land on rows the survivor already has', meta: { conflicts: { ENROLLMENT: 1 } } }))
    open()
    await preview()
    expect(await screen.findByText('Both records hold the same thing: 1 school year. Sort that out on one record first.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument()
  })

  it('a dry run that fails for no stated reason offers a retry', async () => {
    apiPost.mockRejectedValueOnce(new AxiosError('Network Error', 'ERR_NETWORK')).mockResolvedValueOnce(PLAN)
    open()
    await preview()
    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('list', { name: 'What the merge does' })).toBeInTheDocument()
  })

  it('a refused merge shows in place: turned off on the server, or not a likely match', async () => {
    mergeOn = true
    apiPost
      .mockResolvedValueOnce(PLAN)
      .mockRejectedValueOnce(envelope(409, { code: 'STUDENT_MERGE_DISABLED', message: 'Merging student records is not turned on for this tenant; a dry run is allowed', meta: { flag: 'acadStudentMerge' } }))
    open()
    await preview()
    await userEvent.click(await screen.findByRole('checkbox'))
    await userEvent.click(screen.getByRole('button', { name: 'Merge records' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Merging is not turned on for this school yet.')
    expect(onClose).not.toHaveBeenCalled()
  })

  it('a merge refused for its size says how much is too much, and stays open', async () => {
    mergeOn = true
    apiPost.mockResolvedValueOnce(PLAN).mockRejectedValueOnce(envelope(409, { code: 'MERGE_TOO_LARGE', message: 'The duplicate has 120 rows to move; one merge moves at most 90', meta: { rows: 120, max: 90 } }))
    open()
    await preview()
    await userEvent.click(await screen.findByRole('checkbox', { name: CONFIRM }))
    await userEvent.click(screen.getByRole('button', { name: 'Merge records' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('The other record has 120 items to move; one merge moves at most 90.')
    expect(onClose).not.toHaveBeenCalled()
  })

  it('a record that changed while merging reloads and closes', async () => {
    mergeOn = true
    apiPost
      .mockResolvedValueOnce(PLAN)
      .mockRejectedValueOnce(envelope(409, { code: 'MERGE_CHANGED', message: 'One of the records changed while merging; read them again and retry', meta: { survivorStudentId: 'new', duplicateStudentId: 'old' } }))
    open()
    await preview()
    await userEvent.click(await screen.findByRole('checkbox', { name: CONFIRM }))
    await userEvent.click(screen.getByRole('button', { name: 'Merge records' }))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(toast.info).toHaveBeenCalledWith('One of the records changed while merging. They have been reloaded; try again.', { id: 'version-conflict' })
  })
})
