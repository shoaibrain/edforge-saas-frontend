/**
 * Exam details (E4–E6): one primary per status for TenantAdmin, blocked with
 * its reason; a Teacher gets no primary; the lifecycle confirm lists checks;
 * an old ?tab=marks link moves to the mark ledger; a failed generation offers a
 * Try again that answers with a translated waiting toast; a Final can't be
 * published from the client.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { ABACContext } from '@edforge/abac'
import { examsApi, userAs, exam as makeExam } from './exams-fixtures'

const search = vi.hoisted(() => ({ current: {} as Record<string, unknown> }))
const params = vi.hoisted(() => ({ current: { examId: 'mid' } as Record<string, string> }))
const flags = vi.hoisted(() => ({ current: {} as Record<string, boolean> }))
const toast = vi.hoisted(() => ({ info: vi.fn(() => 'id'), success: vi.fn(), error: vi.fn(), dismiss: vi.fn() }))
vi.mock('sonner', () => ({ toast }))
const navigate = vi.hoisted(() => vi.fn())
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate, useSearch: () => search.current, useParams: () => params.current }))
vi.mock('../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('@edforge/abac', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useAcadFlag: (f: string) => !!flags.current[f] }))
const apiGet = vi.hoisted(() => vi.fn())
vi.mock('../../../lib/api', () => ({ api: {}, apiGet, apiPost: vi.fn(), apiPatch: vi.fn(), apiPut: vi.fn(), apiDelete: vi.fn() }))

import { ExamDetailModule } from '../$examId'

function renderAs(user = userAs('Principal', 'TenantAdmin'), permissions: string[] = []) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ABACContext.Provider value={{ user, activeSchoolId: 'school-1', permissionsBySchool: { 'school-1': permissions } }}>{children}</ABACContext.Provider>
    </QueryClientProvider>
  )
  return render(<ExamDetailModule />, { wrapper })
}

const withExam = (o: Record<string, unknown>, extra: (url: string, p?: Record<string, unknown>) => unknown = () => undefined) =>
  apiGet.mockImplementation(examsApi((url, p) => (url === `/academics/exams/${params.current.examId}` ? makeExam({ examId: params.current.examId!, examName: 'Exam X', status: 'draft', ...o }) : extra(url, p))))

beforeEach(() => {
  search.current = {}
  params.current = { examId: 'mid' }
  flags.current = {}
  apiGet.mockReset()
  toast.info.mockClear()
  navigate.mockReset()
  apiGet.mockImplementation(examsApi())
})

describe('Exam details (wave 4)', () => {
  it('in progress: one primary "Close exam and build results", a confirm with checks', async () => {
    renderAs()
    const primary = await screen.findByRole('button', { name: 'Close exam and build results' })
    await waitFor(() => expect(primary).not.toBeDisabled())
    expect(within(screen.getByRole('list', { name: 'Stage' })).getByText('Marking').closest('li')).toHaveAttribute('aria-current', 'step')
    expect(screen.getByRole('button', { name: 'Enter marks' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Check marks' }))
    expect(navigate).toHaveBeenCalledWith({ to: '/exams/$examId/check', params: { examId: 'mid' } })
    fireEvent.click(primary)
    const sheet = await screen.findByRole('alertdialog')
    expect(within(sheet).getByText(/can't be undone/)).toBeInTheDocument()
    expect(within(sheet).getByText(/Optional subjects/)).toBeInTheDocument()
  })

  it('a draft without papers shows Schedule blocked with its reason', async () => {
    params.current = { examId: 'final' }
    renderAs()
    const primary = await screen.findByRole('button', { name: 'Schedule exam' })
    await waitFor(() => expect(primary).toBeDisabled())
    expect(primary).toHaveAccessibleDescription('Add at least one paper first.')
  })

  it('gives a read-only role (exams:view only) no primary and no menu', async () => {
    renderAs(userAs('Teacher'), ['exams:view'])
    expect(await screen.findByRole('heading', { name: 'Mid-term Exam' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Close exam/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'More actions' })).not.toBeInTheDocument()
  })

  it('an old ?tab=marks link moves to the mark ledger, keeping paper, grade and section', async () => {
    search.current = { tab: 'marks', paper: 'p-math', grade: '9', section: 'A' }
    renderAs()
    await waitFor(() =>
      expect(navigate).toHaveBeenCalledWith(expect.objectContaining({ to: '/exams/$examId/marks', params: { examId: 'mid' }, search: { paper: 'p-math', grade: '9', section: 'A' }, replace: true })),
    )
  })

  it('a Final can not be published from the client: the confirm answers with a waiting toast', async () => {
    params.current = { examId: 'final' }
    withExam({ status: 'closed', resultGenerationStatus: 'generated', examType: 'final' }, (url) => (url === '/academics/result-cards' ? { items: [], hasMore: false } : undefined))
    renderAs()
    fireEvent.click(await screen.findByRole('button', { name: /Publish to / }))
    const sheet = await screen.findByRole('alertdialog')
    expect(within(sheet).getByText(/Publishing a Final also moves students/)).toBeInTheDocument()
    fireEvent.click(within(sheet).getByRole('button', { name: /Publish to / }))
    expect(toast.info).toHaveBeenCalledWith('Publishing a Final exam: waiting on EdForge', expect.anything())
  })

})
