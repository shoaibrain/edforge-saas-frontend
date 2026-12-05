/// <reference types="@testing-library/jest-dom" />
/**
 * Exams on a phone, the one data view (#756 §6.5, P4): search by name, Stage
 * (Ready to publish, Entering marks, Published) and Grade on the year's loaded
 * exams; the sheet counts the rows the list then shows; the desktop's own
 * grade and type parameters narrow nothing without a chip.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { initI18n } from '@edforge/i18n'
import { resetViewport, setPhone } from '../../../../../../../test-utils/phone'
import { PhoneExams } from '../PhoneExams'

const navigate = vi.fn()
let search: Record<string, unknown> = {}

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate, useSearch: () => search }))
vi.mock('../../../../hooks/useExamsContext', () => ({
  useExamsContext: () => ({
    schoolId: 's1',
    today: '2026-12-01',
    year: { yearId: 'y1' },
    yearLoading: false,
    academicYearId: 'y1',
    terms: [],
    perms: { view: true, viewCards: false },
    gradeOrder: ['8', '9', '10'],
    gradeLabel: (g: string) => `Grade ${g}`,
  }),
}))
const exam = (examId: string, examName: string, status: string, gradeLevels: string[]) => ({
  examId,
  examName,
  status,
  gradeLevels,
  examType: 'terminal',
  startDate: '2026-11-01',
  endDate: '2026-11-05',
})
const EXAMS = [
  exam('e1', 'First Terminal', 'closed', ['8']),
  exam('e2', 'Second Terminal', 'in_progress', ['8', '9']),
  exam('e3', 'Unit Test', 'published', ['10']),
  exam('e4', 'Final', 'scheduled', ['9']),
]
vi.mock('../../../../hooks/useExams', () => ({ useYearExams: () => ({ data: { items: EXAMS, complete: true }, isLoading: false, isError: false, error: null, refetch: vi.fn() }) }))
vi.mock('../../../../hooks/useExamCourses', () => ({ useExamCoursesFor: () => ({ byExam: new Map(), isLoading: false }) }))
vi.mock('../../../../hooks/useResultCards', () => ({ useDraftCardCounts: () => new Map() }))

const wrote = () => (navigate.mock.calls.at(-1)?.[0] as { search: (p: Record<string, unknown>) => Record<string, unknown> }).search(search)

describe('Exams on a phone', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })
  beforeEach(() => {
    vi.clearAllMocks()
    setPhone()
    search = {}
  })
  afterEach(() => resetViewport())

  it('offers Stage and Grade, and counts what the list then shows: OR within, AND across', async () => {
    const user = userEvent.setup()
    render(<PhoneExams />)
    expect(screen.getByPlaceholderText('Search exams')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Filters' }))
    const sheet = await screen.findByRole('dialog', { name: 'Filters' })
    expect(within(within(sheet).getByRole('group', { name: 'Stage' })).getAllByRole('checkbox').map((c) => c.textContent)).toEqual([
      'Ready to publish',
      'Entering marks',
      'Published',
    ])
    expect(within(within(sheet).getByRole('group', { name: 'Grade' })).getAllByRole('checkbox').map((c) => c.textContent)).toEqual(['Grade 8', 'Grade 9', 'Grade 10'])
    expect(within(sheet).getByRole('button', { name: 'Show 4 results' })).toBeInTheDocument()
    await user.click(within(sheet).getByRole('checkbox', { name: 'Ready to publish' }))
    await user.click(within(sheet).getByRole('checkbox', { name: 'Entering marks' }))
    expect(within(sheet).getByRole('button', { name: 'Show 2 results' })).toBeInTheDocument()
    await user.click(within(sheet).getByRole('checkbox', { name: 'Grade 9' }))
    expect(within(sheet).getByRole('button', { name: 'Show 1 result' })).toBeInTheDocument()
    await user.click(within(sheet).getByRole('button', { name: 'Show 1 result' }))
    expect(wrote()).toEqual({ filters: 'stage:ready,marking;grade:9' })
  })

  it('shows only the rows that pass, with a chip for each filter, and ignores the desktop’s hidden grade', () => {
    search = { filters: 'stage:published,marking', grade: '8' }
    render(<PhoneExams />)
    expect(screen.getByText('Second Terminal')).toBeInTheDocument()
    expect(screen.getByText('Unit Test')).toBeInTheDocument()
    expect(screen.queryByText('First Terminal')).not.toBeInTheDocument()
    expect(screen.queryByText('Final')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Remove filter Entering marks' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Remove filter Published' })).toBeInTheDocument()
  })

  it('says so when search and filters leave nothing, and Clear filters clears both', async () => {
    search = { q: 'terminal', filters: 'stage:published' }
    const user = userEvent.setup()
    render(<PhoneExams />)
    expect(screen.getByText('No exams match these filters')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(wrote()).toEqual({ q: undefined, filters: undefined })
  })
})
