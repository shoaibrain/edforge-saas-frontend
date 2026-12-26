/// <reference types="@testing-library/jest-dom" />
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider, useQueries, useQuery, keepPreviousData } from '@tanstack/react-query'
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
vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), info: vi.fn() }) }))
vi.mock('@edforge/abac', async () => ({ ...(await vi.importActual<object>('@edforge/abac')), usePermission: () => true }))
const answers: Record<string, (items: typeof enrollments) => void> = {}
vi.mock('../../../../hooks/useExamRosterPage', () => ({
  useExamRosterPage: ({ search }: { search: string }) =>
    useQuery({
      queryKey: ['roster-page', search],
      queryFn: () =>
        search ? new Promise<{ items: typeof enrollments; next: undefined }>((done) => { answers[search] = (items) => done({ items, next: undefined }) }) : Promise.resolve({ items: enrollments, next: undefined }),
      placeholderData: keepPreviousData,
    }),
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

// The search's rows arrive after the score was typed: the score must stay.
describe('a score typed while a search is on its way', () => {
  it('stays on the sheet, unsaved, when the results leave that student out', async () => {
    setScreen(false)
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={qc}><MarksTab ctx={ctx} exam={exam} data={data} abilities={abilities} mine={null} search={{}} set={vi.fn()} onBack={vi.fn()} /></QueryClientProvider>)
    await screen.findByRole('textbox', { name: /mark for Aarav Sharma/i })

    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'bi' } })
    await vi.waitFor(() => expect(answers.bi).toBeDefined(), { timeout: 2000 })
    fireEvent.change(screen.getByRole('textbox', { name: /mark for Aarav Sharma/i }), { target: { value: '72' } })
    answers.bi!([enrollments[1]!])

    await new Promise((r) => setTimeout(r, 200))
    expect(screen.getByRole('textbox', { name: /mark for Aarav Sharma/i })).toHaveValue('72')
    expect(screen.getByRole('textbox', { name: /mark for Bina Rai/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /discard/i })).toBeEnabled()
  })
})
