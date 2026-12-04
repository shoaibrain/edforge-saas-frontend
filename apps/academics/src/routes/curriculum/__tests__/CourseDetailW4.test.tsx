/**
 * Course details (E7): banner, facts and About / Classes tabs; Learning goals
 * only while acadStandards is on; Edit only with courses:edit; exams this
 * year from the year's exam papers; the legacy page while the flag is off.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { ABACContext } from '@edforge/abac'
import { examsApi, userAs, COURSES } from '../../exams/__tests__/exams-fixtures'

const search = vi.hoisted(() => ({ current: {} as Record<string, unknown> }))
const flags = vi.hoisted(() => ({ current: { acadCourseDetail: true } as Record<string, boolean> }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn(), useSearch: () => search.current, useParams: () => ({ courseId: 'c-math' }) }))
vi.mock('../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('@edforge/abac', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useAcadFlag: (f: string) => !!flags.current[f] }))
vi.mock('../legacy/CourseDetailPage', () => ({ CourseDetailPage: () => <div>legacy course page</div> }))
const apiGet = vi.hoisted(() => vi.fn())
vi.mock('../../../lib/api', () => ({ api: {}, apiGet, apiPost: vi.fn(), apiPatch: vi.fn(), apiPut: vi.fn(), apiDelete: vi.fn() }))

import { CourseDetailPage } from '../$courseId'

function renderAs(user = userAs('Principal', 'TenantAdmin'), permissions: string[] = []) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ABACContext.Provider value={{ user, activeSchoolId: 'school-1', permissionsBySchool: { 'school-1': permissions } }}>{children}</ABACContext.Provider>
    </QueryClientProvider>
  )
  return render(<CourseDetailPage />, { wrapper })
}

beforeEach(() => {
  search.current = {}
  flags.current = { acadCourseDetail: true }
  apiGet.mockReset()
  apiGet.mockImplementation(
    examsApi((url) => {
      if (url === '/academics/courses/c-math') return { ...COURSES[0], description: 'Algebra and geometry.', objectives: ['Solve equations'], courseType: 'core', requirement: 'compulsory', createdAt: '2026-04-01T00:00:00Z', updatedAt: '2026-04-02T00:00:00Z' }
      if (url === '/academics/sections') return { items: [{ sectionId: 's1', courseId: 'c-math', sectionName: 'Grade 9 A', primaryTeacherName: 'Sita Rana', currentEnrollment: 28, maxEnrollment: 32, isActive: true }], hasMore: false }
      return undefined
    }),
  )
})

describe('Course details (wave 4)', () => {
  it('shows the banner, facts and the About tab with exams this year', async () => {
    renderAs()
    expect(await screen.findByRole('heading', { name: 'Mathematics' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /About/ })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /Classes/ })).toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: /Learning goals/ })).not.toBeInTheDocument()
    expect(screen.getByText('Solve equations')).toBeInTheDocument()
    expect(await screen.findByText('Mid-term Exam')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Edit course/ })).toBeInTheDocument()
  })

  it('shows the curriculum, subject and credit hours in words, not raw values', async () => {
    apiGet.mockImplementation(
      examsApi((url) => {
        if (url === '/academics/courses/c-math') return { ...COURSES[0], courseName: 'Nepali', academicSubject: 'nepali', subjectArea: 'world_languages', curriculumRef: 'CDC_NCF_2076', credits: 1, courseType: 'required' }
        if (url === '/academics/sections') return { items: [], hasMore: false }
        return undefined
      }),
    )
    renderAs()
    expect(await screen.findByRole('heading', { name: 'Nepali' })).toBeInTheDocument()
    expect(screen.getByText('CDC National Curriculum Framework 2076')).toBeInTheDocument()
    expect(screen.queryByText('CDC_NCF_2076')).not.toBeInTheDocument()
    expect(screen.getByText('credit hour')).toBeInTheDocument()
    expect(screen.getByText(/^Subject: Nepali/)).toBeInTheDocument()
    expect(screen.queryByText(/World Languages/)).not.toBeInTheDocument()
  })

  it('keeps ?tab=sections working and lists the classes', async () => {
    search.current = { tab: 'sections' }
    renderAs()
    expect(await screen.findByText('Grade 9 A')).toBeInTheDocument()
  })

  it('shows Learning goals only with acadStandards on, and no Edit without courses:edit', async () => {
    flags.current = { acadCourseDetail: true, acadStandards: true }
    renderAs(userAs('Teacher'), ['courses:view'])
    expect(await screen.findByRole('tab', { name: /Learning goals/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Edit course/ })).not.toBeInTheDocument()
  })

  it('renders the legacy page while acadCourseDetail is off', () => {
    flags.current = {}
    renderAs()
    expect(screen.getByText('legacy course page')).toBeInTheDocument()
  })
})
