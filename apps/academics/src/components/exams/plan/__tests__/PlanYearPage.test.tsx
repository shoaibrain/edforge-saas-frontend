import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'

const navigate = vi.hoisted(() => vi.fn())
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate }))
const createExam = vi.hoisted(() => vi.fn())
vi.mock('../../../../services/academics.service', () => ({ createExam }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

import { PlanYearPage } from '../PlanYearPage'

const terms = [
  { id: 't1', name: 'First Term', sequence: 1, startDate: '2026-04-14', endDate: '2026-07-31', examStartDate: '2026-07-20', examEndDate: '2026-07-30' },
  { id: 't2', name: 'Second Term', sequence: 2, startDate: '2026-08-01', endDate: '2026-11-15' },
  { id: 't3', name: 'Third Term', sequence: 3, startDate: '2026-11-16', endDate: '2027-02-28', examStartDate: '2027-02-15', examEndDate: '2027-02-26' },
]
const ctx = {
  schoolId: 'school-1',
  academicYearId: 'y1',
  yearLabel: '2083',
  calendar: 'gregorian',
  lang: 'en',
  terms,
  pattern: ['unit_test', 'terminal', 'final', 'monthly_test'],
  archetype: null,
  gradeChoices: [{ value: 'NUR', label: 'Nursery' }, { value: '1', label: 'Grade 1' }, { value: '9', label: 'Grade 9' }],
  gradeOrder: ['NUR', '1', '9'],
  gradeLabel: (c: string) => c,
} as never

function renderPage(existing: { examName: string }[] = []) {
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
  return render(<PlanYearPage ctx={ctx} yearExams={existing as never} />, { wrapper })
}

beforeEach(() => {
  navigate.mockReset()
  createExam.mockReset().mockResolvedValue({ examId: 'x' })
})

describe('Plan this year\'s exams', () => {
  it('lists the plan for the chosen scheme and explains what each exam does', () => {
    renderPage()
    expect(screen.getByRole('heading', { level: 1, name: "Plan this year's exams" })).toBeInTheDocument()
    expect(screen.getByText(/result card goes to families/)).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'What will be created' }).querySelectorAll('li').length).toBe(6)
  })

  it('creates every planned exam as a draft with its term and grades, and nothing else', async () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Create 6 draft exams' }))
    await waitFor(() => expect(createExam).toHaveBeenCalledTimes(6))
    const first = createExam.mock.calls[0]![0]
    expect(first).toMatchObject({ schoolId: 'school-1', academicYearId: 'y1', gradeLevels: ['NUR', '1', '9'] })
    expect(first).not.toHaveProperty('status')
    expect(createExam.mock.calls.map(([d]) => d.examType).sort()).toEqual(['final', 'terminal', 'terminal', 'unit_test', 'unit_test', 'unit_test'])
  })

  it('skips exams that already exist', async () => {
    renderPage([{ examName: 'First Terminal Exam' }])
    fireEvent.click(screen.getByRole('button', { name: 'Create 5 draft exams' }))
    await waitFor(() => expect(createExam).toHaveBeenCalledTimes(5))
    expect(screen.getByText(/already exists, skipped/)).toBeInTheDocument()
  })

  it('shows no create button count without grades', () => {
    renderPage()
    for (const box of screen.getAllByRole('checkbox')) fireEvent.click(box)
    expect(screen.getByRole('button', { name: 'Create 0 draft exams' })).toBeDisabled()
  })
})
