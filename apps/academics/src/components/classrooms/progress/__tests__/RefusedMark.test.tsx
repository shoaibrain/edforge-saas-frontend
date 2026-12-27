/// <reference types="@testing-library/jest-dom" />
/** A mark the server refuses stays on screen until a save of its cell goes through. */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useAcademicsI18n } from '../../../../lib/i18n'
import type { MarkRow, ProgressColumn } from '../../../../lib/progress'
import { MarksLens } from '../ProgressLenses'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn(), dismiss: vi.fn() } }))
vi.mock('../../../../lib/api', () => ({ api: {}, apiGet: vi.fn(), apiPost: vi.fn(), apiPut: vi.fn(), apiPatch: vi.fn(), apiDelete: vi.fn() }))

import { apiPost } from '../../../../lib/api'

const post = apiPost as unknown as ReturnType<typeof vi.fn>

const quiz: ProgressColumn = { id: 'q1', name: 'Quiz 1', possible: 20, date: '2026-05-01', linked: false }
const row = { studentId: 's1', name: 'Abby Kent', number: '1', left: false, isFinal: false, belowPass: false, term: null, cells: { q1: { kind: 'mark', earned: 12, possible: 20, below: false } } } as unknown as MarkRow
const save = { schoolId: 'sch-1', sectionId: 'sec-1', courseId: 'c-1', courseName: 'Science', termId: 't-1', academicYearId: 'y-1', teacherId: 'staff-1' }

function Lens() {
  const { t } = useAcademicsI18n()
  return <MarksLens rows={[row]} allRows={[row]} columns={[quiz]} categories={[]} canEdit save={save} passMark={null} openStudentId={null} onOpenStudent={vi.fn()} onOpenClasswork={vi.fn()} calendar="gregorian" t={t} />
}

const cell = () => screen.getByRole('button', { name: /Abby Kent.*Quiz 1/ })
const input = () => screen.getByRole('textbox', { name: /Mark for Abby Kent/ })
const type = async (user: ReturnType<typeof userEvent.setup>, value: string) => {
  await user.click(cell())
  await user.clear(input())
  await user.type(input(), `${value}{Enter}`)
}

beforeEach(() => vi.clearAllMocks())

describe('a refused mark', () => {
  it('stays in the cell, marked not saved, and is sent again only on purpose', async () => {
    const user = userEvent.setup()
    post.mockRejectedValueOnce(Object.assign(new Error('The grade changed since it was read; retry.'), { response: { status: 409, data: { message: 'The grade changed since it was read; retry.' } } }))
    render(<QueryClientProvider client={new QueryClient()}><Lens /></QueryClientProvider>)

    await type(user, '17')
    expect(await screen.findByText('Not saved')).toBeInTheDocument()
    expect(cell()).toHaveTextContent('17')

    // Opening the cell and leaving it sends nothing.
    await user.click(cell())
    expect(input()).toHaveValue('17')
    await user.tab()
    expect(post).toHaveBeenCalledTimes(1)
    expect(cell()).toHaveTextContent('17')

    post.mockResolvedValue({})
    await user.click(cell())
    await user.keyboard('{Enter}')
    await waitFor(() => expect(post).toHaveBeenCalledTimes(2))
    expect(post.mock.calls[1]![1]).toMatchObject({ assignment: { earnedPoints: 17 } })
    await waitFor(() => expect(screen.queryByText('Not saved')).not.toBeInTheDocument())
  })

  it('is given up by typing the stored mark again', async () => {
    const user = userEvent.setup()
    post.mockRejectedValueOnce(new Error('no'))
    render(<QueryClientProvider client={new QueryClient()}><Lens /></QueryClientProvider>)
    await type(user, '17')
    await screen.findByText('Not saved')
    await type(user, '12')
    expect(screen.queryByText('Not saved')).not.toBeInTheDocument()
    expect(cell()).toHaveTextContent('12')
    expect(post).toHaveBeenCalledTimes(1)
  })
})
