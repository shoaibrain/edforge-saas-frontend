/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { courseFacts, type CurriculumCourse } from '../../../../lib/school/curriculum'
import { GradeMapTab } from '../GradeMapTab'

let search: Record<string, unknown> = {}
const navigate = vi.fn((opts: { search?: unknown }) => {
  if (typeof opts.search === 'function') search = (opts.search as (p: Record<string, unknown>) => Record<string, unknown>)(search)
})
let archetype: string | null = 'PABSON'
let students: Record<string, number> | null = { ECD: 15, '1': 13, '4': 20, '11': 1 }

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  useSearch: () => search,
  Link: ({ children, to, params, search: _s, ...rest }: { children: ReactNode; to: string; params?: { courseId?: string }; search?: unknown }) => (
    <a href={to.replace('$courseId', params?.courseId ?? '')} {...rest}>
      {children}
    </a>
  ),
}))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))

function c(id: string, name: string, grades: string[], extra: Partial<CurriculumCourse> = {}): CurriculumCourse {
  return { courseId: id, courseName: name, courseCode: id.toUpperCase(), gradeLevels: grades, credits: 1, isActive: true, ...extra }
}

const SCHOOL = ['ECD', 'PG', '1', '4', '11']
const courses = [
  c('ecd', 'ECD program', ['ECD']),
  c('nep1', 'Nepali Subject', ['1'], { academicSubject: 'nepali' }),
  c('m4', 'Mathematics', ['4'], { academicSubject: 'mathematics' }),
  c('m4b', 'Algebra', ['4'], { academicSubject: 'mathematics' }),
  c('soc4', 'Social Studies', ['4'], { academicSubject: 'social_studies' }),
  c('old', 'Old Science', ['4'], { academicSubject: 'science', isActive: false }),
]

vi.mock('../useCurriculumData', () => ({
  useCurriculumData: () => ({
    year: { yearId: 'y83', name: '2083' },
    facts: courseFacts(courses, SCHOOL),
    usage: new Map(),
    classroomsByCourse: new Map([['soc4', [{ sectionId: 's1', title: 'Social 4', teacherName: null, enrolled: 15, max: 30, period: null }, { sectionId: 's2', title: 'Social 4B', teacherName: null, enrolled: 5, max: 30, period: null }]]]),
    schoolGrades: SCHOOL,
    gradeLabels: new Map(),
    studentsByGrade: students,
    archetype,
    isLoading: false,
  }),
}))

beforeEach(() => {
  search = {}
  navigate.mockClear()
  archetype = 'PABSON'
  students = { ECD: 15, '1': 13, '4': 20, '11': 1 }
})

const rowNames = () => screen.getAllByRole('rowheader').map((h) => h.querySelector('b')?.textContent)

describe('GradeMapTab hero', () => {
  it('counts grades in use, core coverage and each flag', () => {
    render(<GradeMapTab />)
    const hero = screen.getByRole('region', { name: 'Where your grades stand' })
    expect(within(hero).getByText('4 of 5')).toBeInTheDocument()
    expect(within(hero).getByText('49 students · 3 grades have a course')).toBeInTheDocument()
    expect(within(hero).getByText('0 of 3')).toBeInTheDocument()
    expect(within(hero).getByRole('button', { name: '1 students, no course' })).toBeInTheDocument()
    expect(within(hero).getByRole('button', { name: '2 missing a subject' })).toBeInTheDocument()
    expect(within(hero).getByRole('button', { name: '1 no students' })).toBeInTheDocument()
  })

  it('a flag filters the map through the URL', async () => {
    const view = render(<GradeMapTab />)
    await userEvent.click(screen.getByRole('button', { name: '1 students, no course' }))
    expect(search.gfocus).toBe('nocourse')
    view.rerender(<GradeMapTab />)
    expect(rowNames()).toEqual(['Grade 11'])
  })

  it('has no core section or missing marks without archetype rules', () => {
    archetype = 'GENERIC'
    render(<GradeMapTab />)
    expect(screen.queryByText('Core subjects covered')).not.toBeInTheDocument()
    expect(screen.queryByText('compulsory, missing')).not.toBeInTheDocument()
  })
})

describe('GradeMapTab map', () => {
  it('shows names, reporting lines, students, course classes and subject cells', () => {
    render(<GradeMapTab />)
    expect(rowNames()).toEqual(['ECD', 'Playgroup', 'Grade 1', 'Grade 4', 'Grade 11'])
    const g4 = screen.getByRole('row', { name: /Grade 4/ })
    expect(within(g4).getByText('Basic')).toBeInTheDocument()
    expect(within(g4).getByText('20')).toBeInTheDocument()
    expect(within(g4).getAllByText('2')).toHaveLength(2)
    expect(within(g4).getByText('2 courses')).toBeInTheDocument()
    expect(within(g4).getAllByText('compulsory, missing')).toHaveLength(5)
    expect(screen.getByRole('row', { name: /Playgroup/ })).toHaveTextContent('Reports as ECD')
  })

  it('warns when a reporting band sits beside everyday grades', () => {
    render(<GradeMapTab />)
    expect(screen.getByRole('note')).toHaveTextContent('Reporting bands sit beside your everyday grades.')
  })

  it('With students hides empty grades', async () => {
    const view = render(<GradeMapTab />)
    await userEvent.click(screen.getByRole('button', { name: 'With students' }))
    view.rerender(<GradeMapTab />)
    expect(rowNames()).toEqual(['ECD', 'Grade 1', 'Grade 4', 'Grade 11'])
  })

  it('leaves out student columns and flags when students cannot be read', () => {
    students = null
    render(<GradeMapTab />)
    expect(screen.queryByRole('columnheader', { name: 'Students' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'With students' })).not.toBeInTheDocument()
  })

  it('a grade opens its panel with courses and what is missing', async () => {
    const view = render(<GradeMapTab />)
    await userEvent.click(screen.getByRole('button', { name: /Grade 4/ }))
    expect(search.grade).toBe('4')
    view.rerender(<GradeMapTab />)
    const panel = screen.getByRole('complementary', { name: 'Grade 4' })
    expect(within(panel).getByText(/No Nepali, English, Science, HPCA, Local course for Grade 4\./)).toBeInTheDocument()
    expect(within(panel).getByRole('link', { name: /Social Studies/ })).toHaveTextContent('2 classrooms')
    expect(within(panel).queryByText('Old Science')).not.toBeInTheDocument()
  })
})
