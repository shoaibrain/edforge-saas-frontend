/// <reference types="@testing-library/jest-dom" />
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider, useQueries, useQuery } from '@tanstack/react-query'
import type { ExamResponseDto } from '@aibrains/shared-types'
import type * as SectionsModule from '../../../../hooks/useSections'
import { MarksTab } from '../MarksTab'
import type { ExamsContext } from '../../../../hooks/useExamsContext'
import type { ExamDetailData } from '../../../../hooks/useExamDetail'
import type { ExamAbilities } from '../../../../lib/exams/abilities'

// 120 students in two sections, served 50 at a time: the odd ones are in 9 B.
const enrollments = Array.from({ length: 120 }, (_, i) => ({ enrollmentId: `e${i}`, studentId: `s${i}`, studentName: `Student ${i}`, gradeLevel: '9', status: 'enrolled' }))
const getEnrollments = vi.fn(async (_school: string, _year: string, o: { cursor?: string }) => {
  const at = Number(o.cursor ?? 0)
  return { items: enrollments.slice(at, at + 50), hasMore: at + 50 < enrollments.length, lastEvaluatedKey: String(at + 50) }
})
vi.mock('../../../../services/academics.service', async () => ({ ...(await vi.importActual<object>('../../../../services/academics.service')), getEnrollments: (...a: Parameters<typeof getEnrollments>) => getEnrollments(...a) }))
vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), info: vi.fn() }) }))
vi.mock('@edforge/abac', async () => ({ ...(await vi.importActual<object>('@edforge/abac')), usePermission: () => true }))
vi.mock('../../../../hooks/useExamScores', () => ({ useSaveMarks: () => ({ save: vi.fn(), saving: false }) }))
vi.mock('../../../../hooks/useSections', async () => {
  const actual = await vi.importActual<typeof SectionsModule>('../../../../hooks/useSections')
  return {
    ...actual,
    useSections: () => useQuery({ queryKey: ['sections'], queryFn: async () => ({ pages: [{ items: [{ sectionId: 'a', sectionName: '9 A' }, { sectionId: 'b', sectionName: '9 B' }] }] }) }),
    useBulkSectionRosters: (ids: string[]) =>
      useQueries({ queries: ids.map((id) => ({ queryKey: ['r', id], queryFn: async () => ({ students: enrollments.filter((_, i) => (i % 2 ? 'b' : 'a') === id).map((e) => ({ studentId: e.studentId })) }) })) }),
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
const data = { papers: [paper], courses: [{ courseId: 'c1', gradeLevels: ['9'] }], scores: { data: { byPaper: new Map() }, isComplete: true, isError: false, refetch: vi.fn() } } as unknown as ExamDetailData

describe('marks for a grade larger than a page', () => {
  it('counts the whole section and pages through it', async () => {
    setScreen(false)
    const user = userEvent.setup()
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={qc}><MarksTab ctx={ctx} exam={exam} data={data} abilities={abilities} mine={null} search={{ section: 'b' }} set={vi.fn()} onBack={vi.fn()} /></QueryClientProvider>)
    expect(await screen.findByRole('textbox', { name: /mark for Student 1\b/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^All ?60$/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^To mark ?60$/ })).toBeInTheDocument()
    expect(screen.getAllByRole('textbox', { name: /mark for/i })).toHaveLength(50)
    // Paging keeps what was typed, so it does not ask to save first.
    await user.type(screen.getByRole('textbox', { name: /mark for Student 1\b/i }), '70')
    await user.click(screen.getByRole('button', { name: /next/i }))
    expect(screen.getAllByRole('textbox', { name: /mark for/i })).toHaveLength(10)
    await user.click(screen.getByRole('button', { name: /previous/i }))
    expect(screen.getByRole('textbox', { name: /mark for Student 1\b/i })).toHaveValue('70')
  })
})
