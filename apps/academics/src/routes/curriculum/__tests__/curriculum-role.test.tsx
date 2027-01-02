/// <reference types="@testing-library/jest-dom" />
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { initI18n } from '@edforge/i18n'
import { ABACContext } from '@edforge/abac'
import type { ReactElement } from 'react'
import { userAs } from '../../exams/__tests__/exams-fixtures'
import { CurriculumModule } from '../index'
import { CourseDetailPage } from '../$courseId'

const search = vi.hoisted(() => ({ tab: undefined as string | undefined }))

vi.mock('@tanstack/react-router', () => ({ useParams: () => ({ courseId: 'c1' }), useNavigate: () => vi.fn(), useSearch: () => ({ tab: search.tab }) }))
vi.mock('../../../hooks/useTermLine', () => ({ useTermLine: () => 'Winter term' }))
vi.mock('../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../CourseDetailW4Page', () => ({ CourseDetailW4Page: () => <div>course-page</div> }))
vi.mock('../../../components/school/curriculum/CourseGrid', () => ({ CourseGrid: () => <div>course-list</div> }))
vi.mock('../../../components/school/curriculum/PhoneCurriculum', () => ({ PhoneCurriculum: () => <div>course-list</div> }))
vi.mock('@edforge/ui', async (orig) => ({ ...(await orig<object>()), useIsPhone: () => true }))

const show = (page: ReactElement, role: string, globalRole?: string) =>
  render(<ABACContext.Provider value={{ user: userAs(role, globalRole), activeSchoolId: 'school-1' }}>{page}</ABACContext.Provider>)

const TITLE = 'Curriculum is for teaching staff'

// The course grid at the plain address, and the phone's list behind `?tab=courses`.
describe.each([undefined, 'courses'])('Curriculum and course pages by role (tab: %s)', (tab) => {
  beforeEach(() => {
    search.tab = tab
  })

  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })

  it.each(['Accountant', 'Staff', 'Counselor', 'Nurse'])('refuses a %s on both pages', (role) => {
    show(<CurriculumModule />, role)
    show(<CourseDetailPage />, role)
    expect(screen.getAllByRole('heading', { name: TITLE })).toHaveLength(2)
    expect(screen.queryByText('course-list')).toBeNull()
    expect(screen.queryByText('course-page')).toBeNull()
  })

  it.each([['Principal', 'TenantUser'], ['VicePrincipal', 'TenantUser'], ['Teacher', 'TenantUser'], ['Staff', 'TenantAdmin']])('opens both for a %s (%s)', (role, globalRole) => {
    show(<CurriculumModule />, role, globalRole)
    show(<CourseDetailPage />, role, globalRole)
    expect(screen.queryByRole('heading', { name: TITLE })).toBeNull()
    expect(screen.getByText('course-list')).toBeInTheDocument()
    expect(screen.getByText('course-page')).toBeInTheDocument()
  })
})
