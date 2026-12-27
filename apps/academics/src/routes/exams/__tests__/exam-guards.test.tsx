/**
 * #1608 guards on the exam page (EXM-1, EXM-2):
 * - closing before the last exam day asks for a reason (10–500 characters)
 *   and sends it as overrideReason; a 409 EXAM_CLOSE_BEFORE_END_DATE opens
 *   the same field;
 * - publishing with cards missing a remark or conduct asks "Publish anyway?"
 *   before any card is published, then resends with
 *   acknowledgeIncompleteRemarks.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AxiosError, type AxiosResponse } from 'axios'
import type { ReactNode } from 'react'
import { ABACContext } from '@edforge/abac'
import { day, examsApi, userAs, exam as makeExam } from './exams-fixtures'

const search = vi.hoisted(() => ({ current: {} as Record<string, unknown> }))
const params = vi.hoisted(() => ({ current: { examId: 'mid' } as Record<string, string> }))
const toast = vi.hoisted(() => ({ info: vi.fn(() => 'id'), success: vi.fn(), error: vi.fn(), dismiss: vi.fn() }))
// A school without score sheets keeps these pages.
vi.mock('@edforge/api-client/hooks', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useExamScoreSheets: () => ({ state: 'off', data: undefined, error: null, refetch: vi.fn() }) }))
vi.mock('sonner', () => ({ toast }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn(), useSearch: () => search.current, useParams: () => params.current }))
vi.mock('../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
const apiGet = vi.hoisted(() => vi.fn())
const apiPatch = vi.hoisted(() => vi.fn())
vi.mock('../../../lib/api', () => ({ api: {}, apiGet, apiPost: vi.fn(), apiPatch, apiPut: vi.fn(), apiDelete: vi.fn() }))

import { ExamDetailModule } from '../$examId'

function renderPage() {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ABACContext.Provider value={{ user: userAs('Principal', 'TenantAdmin'), activeSchoolId: 'school-1', permissionsBySchool: { 'school-1': [] } }}>{children}</ABACContext.Provider>
    </QueryClientProvider>
  )
  return render(<ExamDetailModule />, { wrapper })
}

const conflict = (data: Record<string, unknown>) => new AxiosError('Conflict', 'ERR_BAD_REQUEST', undefined, undefined, { status: 409, data: { statusCode: 409, message: 'Conflict', ...data } } as AxiosResponse)

const withExam = (o: Record<string, unknown>, extra: (url: string) => unknown = () => undefined) =>
  apiGet.mockImplementation(examsApi((url) => (url === `/academics/exams/${params.current.examId}` ? makeExam({ examId: params.current.examId!, examName: 'Exam X', status: 'draft', ...o }) : extra(url))))

const statusCalls = () => apiPatch.mock.calls.filter(([url]) => String(url).includes('/status'))

beforeEach(() => {
  search.current = {}
  params.current = { examId: 'mid' }
  apiGet.mockReset()
  apiPatch.mockReset()
  toast.error.mockClear()
})

describe('Closing before the last exam day (EXM-1)', () => {
  it('asks for a 10–500 character reason and sends it as overrideReason', async () => {
    withExam({ status: 'in_progress', endDate: day(3) })
    apiPatch.mockResolvedValue(makeExam({ examId: 'mid', examName: 'Exam X', status: 'closed' }))
    renderPage()
    const primary = await screen.findByRole('button', { name: 'Close exam and build results' })
    await waitFor(() => expect(primary).not.toBeDisabled())
    fireEvent.click(primary)
    const sheet = await screen.findByRole('alertdialog')
    expect(within(sheet).getByText(/Closing before it needs a reason/)).toBeInTheDocument()
    const reason = within(sheet).getByRole('textbox', { name: /Why close early/ })
    expect(reason).toHaveAttribute('maxlength', '500')

    fireEvent.change(reason, { target: { value: 'too short' } })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Close exam and build results' }))
    expect(await within(sheet).findByText('Write at least 10 characters')).toBeInTheDocument()
    expect(within(sheet).getByRole('button', { name: 'Close exam and build results' })).toBeDisabled()
    expect(statusCalls()).toHaveLength(0)

    fireEvent.change(reason, { target: { value: '  All papers were sat early because of the festival.  ' } })
    const confirm = within(sheet).getByRole('button', { name: 'Close exam and build results' })
    expect(confirm).not.toBeDisabled()
    fireEvent.click(confirm)
    await waitFor(() => expect(statusCalls()).toHaveLength(1))
    expect(statusCalls()[0]![1]).toEqual({ targetStatus: 'closed', overrideReason: 'All papers were sat early because of the festival.' })
  })

  it('does not ask on or after the last day', async () => {
    withExam({ status: 'in_progress', endDate: day(-1) })
    renderPage()
    const primary = await screen.findByRole('button', { name: 'Close exam and build results' })
    await waitFor(() => expect(primary).not.toBeDisabled())
    fireEvent.click(primary)
    const sheet = await screen.findByRole('alertdialog')
    expect(within(sheet).queryByRole('textbox', { name: /Why close early/ })).not.toBeInTheDocument()
  })

  it('opens the reason field when the server answers 409 EXAM_CLOSE_BEFORE_END_DATE', async () => {
    withExam({ status: 'in_progress', endDate: day(-1) })
    apiPatch.mockRejectedValueOnce(conflict({ code: 'EXAM_CLOSE_BEFORE_END_DATE' })).mockResolvedValue(makeExam({ examId: 'mid', examName: 'Exam X', status: 'closed' }))
    renderPage()
    const primary = await screen.findByRole('button', { name: 'Close exam and build results' })
    await waitFor(() => expect(primary).not.toBeDisabled())
    fireEvent.click(primary)
    const sheet = await screen.findByRole('alertdialog')
    fireEvent.click(within(sheet).getByRole('button', { name: 'Close exam and build results' }))
    const reason = await within(sheet).findByRole('textbox', { name: /Why close early/ })
    expect(within(sheet).getByText(/so closing now is early/)).toBeInTheDocument()
    expect(toast.error).not.toHaveBeenCalled()
    fireEvent.change(reason, { target: { value: 'The last paper moved to an earlier day.' } })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Close exam and build results' }))
    await waitFor(() => expect(statusCalls()).toHaveLength(2))
    expect(statusCalls()[1]![1]).toEqual({ targetStatus: 'closed', overrideReason: 'The last paper moved to an earlier day.' })
  })
})

describe('Closing or publishing with marks missing', () => {
  it('"Close exam anyway" sends the acknowledgement and keeps the early-close reason', async () => {
    withExam({ status: 'in_progress', endDate: day(3) })
    apiPatch.mockRejectedValueOnce(conflict({ code: 'EXAM_MARKS_MISSING', marksLeft: 4 })).mockResolvedValue(makeExam({ examId: 'mid', examName: 'Exam X', status: 'closed' }))
    renderPage()
    const primary = await screen.findByRole('button', { name: 'Close exam and build results' })
    await waitFor(() => expect(primary).not.toBeDisabled())
    fireEvent.click(primary)
    const sheet = await screen.findByRole('alertdialog')
    fireEvent.change(within(sheet).getByRole('textbox', { name: /Why close early/ }), { target: { value: 'The last paper moved to an earlier day.' } })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Close exam and build results' }))
    const ask = await screen.findByRole('alertdialog', { name: 'Some marks are still missing' })
    fireEvent.click(within(ask).getByRole('button', { name: 'Close exam anyway' }))
    await waitFor(() => expect(statusCalls()).toHaveLength(2))
    expect(statusCalls()[1]![1]).toEqual({ targetStatus: 'closed', overrideReason: 'The last paper moved to an earlier day.', acknowledgeMissingMarks: true })
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
  })

  it('says so when "Publish exam anyway" fails', async () => {
    params.current = { examId: 'unit' }
    const cards = [{ cardId: 'a', enrollmentId: 'en-a', status: 'draft', courseScores: [], totalScore: 0, totalMaxMarks: 100, classTeacherRemark: 'Steady work.', conduct: 'Good' }]
    withExam({ status: 'closed', resultGenerationStatus: 'generated' }, (url) => (url === '/academics/result-cards' ? { items: cards, hasMore: false } : url === '/academics/result-cards/a' ? cards[0] : undefined))
    let statusTries = 0
    apiPatch.mockImplementation(async (url: string) => {
      if (!url.includes('/status')) return { status: 'published' }
      if (++statusTries === 1) throw conflict({ code: 'EXAM_MARKS_MISSING', marksLeft: 4 })
      throw new Error('offline')
    })
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: /Publish exam/ }))
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: /Publish exam/ }))
    const ask = await screen.findByRole('alertdialog', { name: 'Some marks are still missing' })
    fireEvent.click(within(ask).getByRole('button', { name: 'Publish exam anyway' }))
    expect(await within(ask).findByRole('alert')).toHaveTextContent(/1 of 1/)
  })
})

describe('Publishing with cards missing a remark or conduct (EXM-2)', () => {
  const card = (id: string, o: Record<string, unknown> = {}) => ({ cardId: id, enrollmentId: `en-${id}`, status: 'draft', courseScores: [], totalScore: 0, totalMaxMarks: 100, classTeacherRemark: 'Steady work.', conduct: 'Good', ...o })

  it('asks "Publish anyway?" with the count before publishing any card, then sends acknowledgeIncompleteRemarks', async () => {
    params.current = { examId: 'unit' }
    const cards = [card('a', { classTeacherRemark: '' }), card('b', { conduct: null }), card('c')]
    withExam({ status: 'closed', resultGenerationStatus: 'generated' }, (url) => {
      if (url === '/academics/result-cards') return { items: cards, hasMore: false }
      const one = url.match(/^\/academics\/result-cards\/([^/]+)$/)
      if (one) return cards.find((c) => c.cardId === one[1])
      return undefined
    })
    apiPatch.mockImplementation(async (url: string) => (url.includes('/status') ? makeExam({ examId: 'unit', examName: 'Exam X', status: 'published' }) : { status: 'published' }))
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: /Publish exam and/ }))
    const sheet = await screen.findByRole('alertdialog')
    fireEvent.click(within(sheet).getByRole('button', { name: /Publish exam and/ }))

    const ask = await screen.findByRole('alertdialog', { name: '2 result cards have no remark or conduct. Publish anyway?' })
    expect(apiPatch).not.toHaveBeenCalled()
    fireEvent.click(within(ask).getByRole('button', { name: 'Publish anyway' }))
    await waitFor(() => expect(statusCalls()).toHaveLength(1))
    expect(statusCalls()[0]![1]).toEqual({ targetStatus: 'published', acknowledgeIncompleteRemarks: true })
  })

  it('reads the server 409 count and asks, then resends with the acknowledgement', async () => {
    params.current = { examId: 'unit' }
    const cards = [card('a')]
    withExam({ status: 'closed', resultGenerationStatus: 'generated' }, (url) => {
      if (url === '/academics/result-cards') return { items: cards, hasMore: false }
      if (url.startsWith('/academics/result-cards/')) return cards[0]
      return undefined
    })
    let statusTries = 0
    apiPatch.mockImplementation(async (url: string) => {
      if (!url.includes('/status')) return { status: 'published' }
      statusTries++
      if (statusTries === 1) throw conflict({ code: 'EXAM_PUBLISH_INCOMPLETE_REMARKS', missingRemarksCount: 12 })
      return makeExam({ examId: 'unit', examName: 'Exam X', status: 'published' })
    })
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: /Publish exam and/ }))
    const sheet = await screen.findByRole('alertdialog')
    fireEvent.click(within(sheet).getByRole('button', { name: /Publish exam and/ }))
    const ask = await screen.findByRole('alertdialog', { name: '12 result cards have no remark or conduct. Publish anyway?' })
    fireEvent.click(within(ask).getByRole('button', { name: 'Publish anyway' }))
    await waitFor(() => expect(statusCalls()).toHaveLength(2))
    expect(statusCalls()[1]![1]).toEqual({ targetStatus: 'published', acknowledgeIncompleteRemarks: true })
  })
})
