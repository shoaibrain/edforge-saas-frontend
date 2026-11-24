/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useAcademicsI18n } from '../../../../../lib/i18n'
import type { MarkRow } from '../../../../../lib/progress'
import { FinalizeStep } from '../FinalizeStep'

const bulkFinalizeGrades = vi.fn()
const onRecordMarks = vi.fn()

vi.mock('../../../../../services/academics.service', async () => ({
  ...(await vi.importActual<object>('../../../../../services/academics.service')),
  bulkFinalizeGrades: (...a: unknown[]) => bulkFinalizeGrades(...a),
}))

const row = (id: string, name: string, over: Partial<MarkRow>): MarkRow => ({ studentId: id, name, number: '', cells: {}, term: { percent: 80, letter: 'A' }, belowPass: false, blanks: 0, isFinal: false, left: false, ...over })
const rows = [
  row('s1', 'Aafrin Khatun', {}),
  row('s2', 'Aaisha Khatun', { term: { percent: 30, letter: 'E' }, belowPass: true, blanks: 1 }),
  row('s3', 'Bikash Gurung', { term: null }),
]

function Harness({ today = '2026-12-30', canRecord = true }: { today?: string; canRecord?: boolean }) {
  const { t } = useAcademicsI18n()
  return (
    <FinalizeStep sectionId="sec-1" schoolId="sch" termId="t3" termName="Term 3" gradesDue="2027-01-14" termEnd={null} today={today} classroomName="World Around US" markRows={rows} passMark={35} calendar="gregorian" onRecordMarks={canRecord ? onRecordMarks : undefined} onDone={vi.fn()} t={t} />
  )
}

function renderStep(today?: string, canRecord?: boolean) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={client}><Harness today={today} canRecord={canRecord} /></QueryClientProvider>)
}

describe('FinalizeStep', () => {
  beforeEach(() => vi.clearAllMocks())

  it('checks the marks first: ready, no marks, blanks and below pass', async () => {
    const user = userEvent.setup()
    renderStep()
    expect(screen.getByRole('heading', { name: 'Finalize Term 3' })).toBeInTheDocument()
    expect(screen.getByText('ready to finalize').previousSibling).toHaveTextContent('2')
    expect(screen.getByText('with no marks yet, left out').previousSibling).toHaveTextContent('1')
    expect(screen.getByText('1 student has a blank mark: Aaisha Khatun.')).toBeInTheDocument()
    expect(screen.getByText("1 of 2 are below the 35% pass mark set in the school's grading policy.")).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Record them, or mark them Missing' }))
    expect(onRecordMarks).toHaveBeenCalled()
  })

  it('names the blanks without offering to record them to someone who may not', () => {
    renderStep(undefined, false)
    expect(screen.getByText('1 student has a blank mark: Aaisha Khatun.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Record them, or mark them Missing' })).not.toBeInTheDocument()
  })

  it('finalizes only after the confirm box, and offers a retry for failures', async () => {
    bulkFinalizeGrades.mockResolvedValue({ finalized: 1, alreadyFinalized: 0, errors: [{ studentId: 's2', courseId: 'c', error: 'Conflict' }] })
    const user = userEvent.setup()
    renderStep()
    const go = screen.getByRole('button', { name: 'Finalize for 2 students' })
    expect(go).toBeDisabled()
    await user.click(screen.getByRole('checkbox', { name: "I've checked the marks and want to post these grades" }))
    await user.click(go)
    await waitFor(() => expect(bulkFinalizeGrades).toHaveBeenCalledWith({ sectionId: 'sec-1', termId: 't3', schoolId: 'sch' }))
    expect(await screen.findByRole('heading', { name: 'Finalized Term 3 for 1 student' })).toBeInTheDocument()
    expect(screen.getByText('Aaisha Khatun: Conflict')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })

  it('stays closed until three weeks before grades are due', () => {
    renderStep('2026-12-01')
    expect(screen.getByText(/Finalizing opens on December 24, 2026/)).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: "I've checked the marks and want to post these grades" })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Finalize for 2 students' })).toBeDisabled()
  })
})
