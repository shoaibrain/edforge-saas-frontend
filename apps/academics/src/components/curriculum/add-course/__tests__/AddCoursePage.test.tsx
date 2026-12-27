/// <reference types="@testing-library/jest-dom" />
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { initI18n } from '@edforge/i18n'
import { cleanup, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import userEvent from '@testing-library/user-event'
import { AddCoursePage } from '../AddCoursePage'

const who = vi.hoisted(() => ({ create: true }))
const created = vi.hoisted(() => vi.fn())
const section = vi.hoisted(() => vi.fn())

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }))
vi.mock('@edforge/abac', () => ({ useResourcePermissions: () => ({ create: who.create }) }))
vi.mock('@edforge/forms', () => ({ useTenantContext: () => ({}) }))
vi.mock('@edforge/api-client/school-reads', () => ({ useSchoolEnabledGradeOptions: () => ({ options: [{ value: '9', label: 'Grade 9' }], isLoading: false }) }))
vi.mock('../../../../hooks/useSchool', () => ({ useCurrentAcademicYear: () => ({ data: { yearId: 'year-1' }, isLoading: false }) }))
vi.mock('../../../../hooks/useYearLabel', () => ({ useYearLabel: () => () => '2026–27' }))
vi.mock('../../../../hooks/useGrades', () => ({
  useDefaultGradingPolicy: () => ({ policy: { letterGrades: [{ letter: 'F', minPercentage: 0 }, { letter: 'A', minPercentage: 90 }] }, scheme: 'letter_gpa' }),
}))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../../../services/academics.service', () => ({ createCourse: created, createSection: section, getCourse: vi.fn() }))
vi.mock('../../../../lib/api', () => ({ apiGet: async () => ({ items: [{ academicSessionId: 'term-1' }] }), apiPost: async () => ({ courseOfferingId: 'offering-1' }) }))
vi.mock('../../../../hooks/useSections', () => ({
  sectionKeys: { all: ['sections'] },
  useAllSchoolSections: () => ({ sections: [{ gradeLevel: '9', sectionNumber: '9A' }, { gradeLevel: '9', sectionNumber: '9B' }], isLoading: false, isError: false, retry: vi.fn() }),
}))
vi.mock('../../../../hooks/useStaff', () => ({
  ENDED_EMPLOYMENT: new Set(),
  useAllSchoolStaff: () => ({ data: [{ staffId: 'staff-1' }], isLoading: false, isError: false, refetch: vi.fn() }),
  getStaffDisplayName: () => 'Ann Lee',
}))
vi.mock('../../../../hooks/useCourses', () => ({ courseKeys: { lists: () => ['courses'] }, useAllSchoolCourses: () => ({ courses: [{ courseId: 'history', courseCode: 'HIS', courseName: 'History', subjectArea: 'social_studies', gradeLevels: ['9'] }], isLoading: false, isError: false, retry: vi.fn() }) }))
vi.mock('../../course-page/useCourseServerChecks', () => ({ useCourseServerChecks: () => ({ rules: { errors: [], warnings: [] } }) }))

const show = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AddCoursePage />
    </QueryClientProvider>,
  )

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})
beforeEach(() => {
  who.create = true
  created.mockReset()
  created.mockResolvedValue({ courseId: 'course-1' })
  section.mockReset()
  section.mockResolvedValue({})
})
afterEach(cleanup)

describe('Add a course', () => {
  it('says another course has the code, and will not save it', async () => {
    const user = userEvent.setup()
    show()
    await user.type(screen.getByRole('textbox', { name: 'Code' }), 'his')
    expect(screen.getByText(/HIS is History's code\./)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Add course/ })).toBeDisabled()
  })

  const fill = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.type(screen.getByRole('textbox', { name: 'Course name' }), 'Personal finance')
    await user.type(screen.getByRole('textbox', { name: 'Code' }), 'PFN')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Subject area' }), 'Social Studies')
    await user.click(screen.getByRole('button', { name: 'Grade 9' }))
  }
  const nameTeacher = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(screen.getByRole('button', { name: 'Teacher for Grade 9' }))
    await user.click(screen.getByRole('radio', { name: 'Ann Lee' }))
  }

  it('makes no class for a grade with no teacher named', async () => {
    const user = userEvent.setup()
    show()
    await fill(user)
    expect(screen.getByText('Same subject area as History.')).toBeInTheDocument()
    expect(screen.getByText('Graded A to F like every other course.')).toBeInTheDocument()
    expect(screen.getByText('Choose later')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Add course/ }))
    expect(await screen.findByText(/is in the curriculum/)).toBeInTheDocument()
    expect(section).not.toHaveBeenCalled()
  })

  it('says how many classes it will make, and Try again makes only the missing ones', async () => {
    const user = userEvent.setup()
    show()
    await fill(user)
    await nameTeacher(user)
    expect(screen.getByText(/makes 2 classes: 9 A and 9 B\./)).toBeInTheDocument()
    expect(screen.getByText('Ann Lee · Makes classes 9 A and 9 B')).toBeInTheDocument()
    section.mockResolvedValueOnce({}).mockRejectedValueOnce(new Error('offline'))
    await user.click(screen.getByRole('button', { name: /Add course/ }))
    expect(await screen.findByText(/These classes aren't made yet: 9 B\./)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText(/Classes made: 9 A and 9 B\./)).toBeInTheDocument()
    expect(created).toHaveBeenCalledTimes(1)
    expect(section.mock.calls.map(([body]) => body.sectionNumber)).toEqual(['9A', '9B', '9B'])
    expect(section.mock.calls[0][0]).toMatchObject({ courseId: 'course-1', primaryTeacherId: 'staff-1', courseOfferingId: 'offering-1' })
  })

  it('says who can add courses to someone who cannot', () => {
    who.create = false
    show()
    expect(screen.getByText("Courses are set by the school's leaders")).toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  })
})
