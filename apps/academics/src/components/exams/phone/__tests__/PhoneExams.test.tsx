/// <reference types="@testing-library/jest-dom" />
/**
 * Exams on a phone, the one data view (#756 §6.5, P4): search by name, Stage
 * (Ready to publish, Entering marks, Published) and Grade on the year's loaded
 * exams; the sheet counts the rows the list then shows; the desktop's own
 * grade and type parameters narrow nothing without a chip. Upright the year
 * is listed by stage with one status per row (board A3, E-2).
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { initI18n } from '@edforge/i18n'
import { resetViewport, setLandscapePhone, setPhone } from '../../../../../../../test-utils/phone'
import { PhoneExams } from '../PhoneExams'

const navigate = vi.fn()
let search: Record<string, unknown> = {}

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate, useSearch: () => search }))
// A Bikram Sambat school: "Published 4 Mangsir".
const SCHOOL = vi.hoisted(() => ({ resolvedSettings: { timezone: 'Asia/Kathmandu', calendarSystem: 'bikram_sambat' } }))
vi.mock('@edforge/config/school-context-channel', () => ({ getSchoolContext: () => SCHOOL, onSchoolChange: () => () => {} }))
vi.mock('../../../../hooks/useExamsContext', () => ({
  useExamsContext: () => ({
    schoolId: 's1',
    today: '2026-12-01',
    year: { yearId: 'y1' },
    yearLoading: false,
    academicYearId: 'y1',
    terms: [{ id: 't1', name: 'Term 1', startDate: '2026-10-01', endDate: '2026-12-30' }],
    perms: { view: true, viewCards: false },
    gradeOrder: ['8', '9', '10'],
    gradeLabel: (g: string) => `Grade ${g}`,
  }),
}))
const exam = (examId: string, examName: string, status: string, gradeLevels: string[], extra: object = {}) => ({
  examId,
  examName,
  status,
  gradeLevels,
  examType: 'terminal',
  startDate: '2026-11-01',
  endDate: '2026-11-05',
  termId: 't1',
  ...extra,
})
const EXAMS = [
  exam('e1', 'First Terminal', 'closed', ['8'], { resultGenerationStatus: 'generated' }),
  exam('e2', 'Second Terminal', 'in_progress', ['8', '9']),
  exam('e3', 'Unit Test', 'published', ['10']),
  exam('e4', 'Final', 'scheduled', ['9'], { startDate: '2026-12-10', endDate: '2026-12-14' }),
]
let items = EXAMS
vi.mock('../../../../hooks/useExams', () => ({ useYearExams: () => ({ data: { items, complete: true }, isLoading: false, isError: false, error: null, refetch: vi.fn() }) }))

const wrote = () => (navigate.mock.calls.at(-1)?.[0] as { search: (p: Record<string, unknown>) => Record<string, unknown> }).search(search)

describe('Exams on a phone', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })
  beforeEach(() => {
    vi.clearAllMocks()
    setPhone()
    search = {}
    items = EXAMS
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
    expect(screen.getByText(/^Second Terminal/)).toBeInTheDocument()
    expect(screen.getByText(/^Unit Test/)).toBeInTheDocument()
    expect(screen.queryByText(/^First Terminal/)).not.toBeInTheDocument()
    expect(screen.queryByText(/^Final/)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Remove filter Entering marks' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Remove filter Published' })).toBeInTheDocument()
  })

  it('upright lists the whole year by stage, one status per row, with no term picker (A3)', () => {
    render(<PhoneExams />)
    expect(screen.getAllByRole('heading').map((h) => h.textContent)).toEqual(['Ready to publish', 'Entering marks', 'Coming up', 'Published'])
    const ready = screen.getByRole('region', { name: 'Ready to publish' })
    const first = within(ready).getByRole('link', { name: /First Terminal · Grade 8/ })
    expect(first).toHaveTextContent('Results ready')
    expect(within(first).getByText('Publish')).toBeInTheDocument()
    const marking = within(screen.getByRole('region', { name: 'Entering marks' })).getByRole('link', { name: /Second Terminal · Grades 8, 9/ })
    // Its dates, and no status word: the section is the status.
    expect(marking).not.toHaveTextContent('In progress')
    expect(within(within(screen.getByRole('region', { name: 'Published' })).getByRole('link', { name: /Unit Test · Grade 10/ })).queryByText('Publish')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Term/ })).not.toBeInTheDocument()
  })

  it('puts a draft whose dates have passed under Dates passed, not Coming up (#1244)', () => {
    items = [...EXAMS, exam('e5', 'Old Draft', 'draft', ['9'], { startDate: '2026-07-21', endDate: '2026-07-26' })]
    render(<PhoneExams />)
    expect(screen.getAllByRole('heading').map((h) => h.textContent)).toEqual(['Dates passed', 'Ready to publish', 'Entering marks', 'Coming up', 'Published'])
    const passed = within(screen.getByRole('region', { name: 'Dates passed' })).getByRole('link', { name: /Old Draft/ })
    expect(passed).toHaveTextContent(/Dates passed: .*Change them or delete the exam/)
    expect(within(screen.getByRole('region', { name: 'Coming up' })).queryByRole('link', { name: /Old Draft/ })).not.toBeInTheDocument()
  })

  it('names an exam every grade sits, or one that names no grade, for all grades', () => {
    items = [exam('e5', 'Term 2 exam', 'published', ['10', '8', '9']), exam('e6', 'Term 1 exam', 'published', [], { endDate: '2026-10-05' })]
    render(<PhoneExams />)
    expect(screen.getByRole('link', { name: /^Term 2 exam · all grades/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /^Term 1 exam · all grades/ })).toBeInTheDocument()
  })

  it('says a closed exam whose results did not build needs them built, with no Publish', () => {
    items = [exam('e7', 'Mid Term', 'closed', ['9'], { resultGenerationStatus: 'failed' })]
    render(<PhoneExams />)
    const row = within(screen.getByRole('region', { name: 'Ready to publish' })).getByRole('link', { name: /Mid Term · Grade 9/ })
    expect(within(row).queryByText('Publish')).not.toBeInTheDocument()
    expect(row).not.toHaveTextContent('Results ready')
  })

  it('on its side keeps the term picker and the status word on each row', () => {
    setLandscapePhone()
    render(<PhoneExams />)
    expect(screen.getByRole('button', { name: /Term/ })).toBeInTheDocument()
    expect(screen.getByText('In progress')).toBeInTheDocument()
    // One tone per stage on every width (S13-01): the desktop's chip, in progress on the warning tone.
    expect(screen.getByText('In progress').className).toContain('--state-warning-bg')
  })

  it('says so when search and filters leave nothing, and Clear filters clears both', async () => {
    search = { q: 'terminal', filters: 'stage:published' }
    const user = userEvent.setup()
    render(<PhoneExams />)
    expect(screen.getByText('No exams match these filters')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(wrote()).toEqual({ q: undefined, filters: undefined })
  })

  describe('when it was published and how many subjects (#1612 B7)', () => {
    const later = { startDate: '2026-12-01', endDate: '2026-12-10' }

    it('a published exam says when it was published, in the school’s calendar', () => {
      items = [exam('e8', 'Term 2 exam', 'published', ['8'], { publishedAt: '2026-11-20T06:15:00.000Z' })]
      render(<PhoneExams />)
      const row = within(screen.getByRole('region', { name: 'Published' })).getByRole('link', { name: /Term 2 exam/ })
      expect(row).toHaveTextContent(/Published \d+ Mangsir/)
    })

    it('an exam published before the server recorded when keeps its dates', () => {
      items = [exam('e9', 'Term 1 exam', 'published', ['8'])]
      render(<PhoneExams />)
      const row = within(screen.getByRole('region', { name: 'Published' })).getByRole('link', { name: /Term 1 exam/ })
      expect(row).not.toHaveTextContent('Published ')
      expect(row).toHaveTextContent(/Kartik/)
    })

    it('an exam entering marks adds its number of subjects, and nothing without the count', () => {
      items = [exam('e10', 'Term 3 exam', 'in_progress', ['8'], { ...later, papersTotal: 6 }), exam('e11', 'Unit test', 'in_progress', ['9'], later)]
      render(<PhoneExams />)
      const marking = screen.getByRole('region', { name: 'Entering marks' })
      expect(within(marking).getByRole('link', { name: /Term 3 exam/ })).toHaveTextContent(/ · 6 subjects$/)
      expect(within(marking).getByRole('link', { name: /Unit test/ })).not.toHaveTextContent('subject')
      // No "4 of 6 marked": the list does not say how many papers are marked.
      expect(marking).not.toHaveTextContent(/of 6/)
    })

    it('a published exam and one still open after its end date also say how many subjects (#779 QA)', () => {
      items = [
        exam('e8', 'Term 2 exam', 'published', ['8'], { publishedAt: '2026-11-20T06:15:00.000Z', papersTotal: 6 }),
        exam('e12', 'Term 4 exam', 'in_progress', ['8'], { startDate: '2026-11-10', endDate: '2026-11-20', papersTotal: 5 }),
      ]
      render(<PhoneExams />)
      expect(within(screen.getByRole('region', { name: 'Published' })).getByRole('link', { name: /Term 2 exam/ })).toHaveTextContent(/Published \d+ Mangsir · 6 subjects$/)
      expect(screen.getByRole('link', { name: /Term 4 exam/ })).toHaveTextContent(/Ended .+, marks still open · 5 subjects$/)
    })

    it('in Nepali, in Nepali digits', async () => {
      await initI18n().changeLanguage('ne')
      try {
        items = [exam('e10', 'Term 3 exam', 'in_progress', ['8'], { ...later, papersTotal: 6 }), exam('e8', 'Term 2 exam', 'published', ['8'], { publishedAt: '2026-11-20T06:15:00.000Z' })]
        render(<PhoneExams />)
        expect(screen.getByRole('link', { name: /Term 3 exam/ })).toHaveTextContent('६ विषय')
        expect(screen.getByRole('link', { name: /Term 2 exam/ })).toHaveTextContent(/मा प्रकाशित$/)
      } finally {
        await initI18n().changeLanguage('en')
      }
    })
  })
})
