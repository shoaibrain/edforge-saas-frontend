/// <reference types="@testing-library/jest-dom" />
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { initI18n } from '@edforge/i18n'
import { cleanup, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import userEvent from '@testing-library/user-event'
import { AddCoursePage } from '../AddCoursePage'

const who = vi.hoisted(() => ({ create: true }))
const created = vi.hoisted(() => vi.fn())

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }))
vi.mock('@edforge/abac', () => ({ useResourcePermissions: () => ({ create: who.create }) }))
vi.mock('@edforge/forms', () => ({ useTenantContext: () => ({}) }))
vi.mock('@edforge/api-client/school-reads', () => ({ useSchoolEnabledGradeOptions: () => ({ options: [{ value: '9', label: 'Grade 9' }], isLoading: false }) }))
vi.mock('../../../../hooks/useSchool', () => ({ useCurrentAcademicYear: () => ({ data: undefined }) }))
vi.mock('../../../../hooks/useYearLabel', () => ({ useYearLabel: () => () => '2026–27' }))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../../../services/academics.service', () => ({ createCourse: created }))
vi.mock('../../../../hooks/useCourses', () => ({ courseKeys: { lists: () => ['courses'] }, useAllSchoolCourses: () => ({ courses: [{ courseCode: 'HIS', courseName: 'History' }], isLoading: false, isError: false, retry: vi.fn() }) }))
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

  it('says who can add courses to someone who cannot', () => {
    who.create = false
    show()
    expect(screen.getByText("Courses are set by the school's leaders")).toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  })
})
