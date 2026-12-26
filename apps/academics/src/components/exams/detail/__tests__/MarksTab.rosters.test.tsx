/// <reference types="@testing-library/jest-dom" />
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider, useQueries, useQuery } from '@tanstack/react-query'
import type { ExamResponseDto } from '@aibrains/shared-types'
import type * as SectionsModule from '../../../../hooks/useSections'
import { MarksTab } from '../MarksTab'
import type { ExamsContext } from '../../../../hooks/useExamsContext'
import type { ExamDetailData } from '../../../../hooks/useExamDetail'
import type { ExamAbilities } from '../../../../lib/exams/abilities'

const enrollments = [
  { enrollmentId: 'e1', studentId: 's1', studentName: 'Aarav Sharma', gradeLevel: '9', status: 'enrolled' },
  { enrollmentId: 'e2', studentId: 's2', studentName: 'Bina Rai', gradeLevel: '9', status: 'enrolled' },
]
/** A grade larger than a page, for the paging test. */
let large = false
vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), info: vi.fn() }) }))
vi.mock('@edforge/abac', async () => ({ ...(await vi.importActual<object>('@edforge/abac')), usePermission: () => true }))
vi.mock('../../../../hooks/useExamRoster', () => ({
  useExamRoster: () => useQuery({ queryKey: ['roster-page', large], queryFn: async () => ({ items: large ? [...enrollments, ...Array.from({ length: 50 }, (_, i) => ({ enrollmentId: `x${i}`, studentId: `x${i}`, studentName: `Extra ${i}`, gradeLevel: '9', status: 'enrolled' }))] : enrollments }) }),
}))
vi.mock('../../../../hooks/useExamScores', () => ({ useSaveMarks: () => ({ save: vi.fn(), saving: false }) }))
vi.mock('../../../../hooks/useSections', async () => {
  const actual = await vi.importActual<typeof SectionsModule>('../../../../hooks/useSections')
  return {
    ...actual,
    useSections: () => useQuery({ queryKey: ['sections'], queryFn: async () => ({ pages: [{ items: [{ sectionId: 'sec1', sectionName: '9 A' }] }] }) }),
    useBulkSectionRosters: (ids: string[]) =>
      useQueries({ queries: ids.map((id) => ({ queryKey: ['r', id], queryFn: async () => ({ students: [{ studentId: 's1', rollNumber: '1' }, { studentId: 's2', rollNumber: '2' }] }) })) }),
  }
})

function setScreen(phone: boolean) {
  window.matchMedia = vi.fn((query: string) => ({
    matches: query.includes(phone ? 'max-width: 767px' : 'min-width: 1024px'),
    media: query, onchange: null, addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
}
const paper = { examCourseId: 'p1', courseId: 'c1', courseName: 'Science', maxMarks: 100, passingMarks: 40, components: [] }
const exam = { examId: 'x9', schoolId: 'school-1', examName: 'Mid term', status: 'in_progress', academicYearId: 'y1', gradeLevels: ['9'] } as unknown as ExamResponseDto
const ctx = { schoolId: 'school-1', gradeLabel: (g: string) => `Grade ${g}` } as unknown as ExamsContext
const abilities = { enterMarks: () => true } as unknown as ExamAbilities
const saved = new Map([['e2', { examScoreId: 'sc2', examCourseId: 'p1', enrollmentId: 'e2', rawScore: 0, notTaking: true, version: 1 }]])
const data = { papers: [paper], courses: [{ courseId: 'c1', gradeLevels: ['9'] }], scores: { data: { byPaper: new Map([['p1', saved]]) }, isComplete: true, isError: false, refetch: vi.fn() } } as unknown as ExamDetailData

// React #185 on the preview: useQueries hands back a new array each render, and
// the classroom lookup built from it re-seeded the sheet on every render.
describe('mark sheet with classroom rosters loaded', () => {
  it.each([['phone', true], ['desktop', false]])('renders an in-progress exam on a %s without an update loop', async (_label, phone) => {
    setScreen(phone)
    const errors: unknown[] = []
    const spy = vi.spyOn(console, 'error').mockImplementation((...a) => { errors.push(a) })
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={qc}><MarksTab ctx={ctx} exam={exam} data={data} abilities={abilities} mine={null} search={{}} set={vi.fn()} onBack={vi.fn()} /></QueryClientProvider>)
    expect(await screen.findByRole('textbox', { name: /mark for Aarav Sharma/i })).toBeInTheDocument()
    // One "Mark", not "Mark mark for …" (HQ QA).
    expect(screen.queryByRole('textbox', { name: /mark mark/i })).toBeNull()
    await new Promise((r) => setTimeout(r, 200))
    spy.mockRestore()
    expect(errors.map((e) => String((e as unknown[])[0])).filter((m) => /Maximum update depth/.test(m))).toEqual([])
  })
})

describe('mark sheet by keyboard and screen reader', () => {
  const draw = () => {
    setScreen(false)
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={qc}><MarksTab ctx={ctx} exam={exam} data={data} abilities={abilities} mine={null} search={{}} set={vi.fn()} /></QueryClientProvider>)
    return screen.findByRole('textbox', { name: /mark for Aarav Sharma/i })
  }

  it('reads the maximum with a box that is over it, and names the rows to fix in words', async () => {
    const box = await draw()
    fireEvent.change(box, { target: { value: '120' } })
    expect(box).toHaveAccessibleDescription('Max 100')
    expect(screen.getByText('Fix the rows that say “Check marks” before saving')).toBeInTheDocument()
  })

  it('moves focus to the first box of the next page', async () => {
    large = true
    await draw()
    fireEvent.click(await screen.findByRole('button', { name: /next/i }))
    expect(screen.getAllByRole('textbox', { name: /mark for/i })[0]).toHaveFocus()
    large = false
  })
})
