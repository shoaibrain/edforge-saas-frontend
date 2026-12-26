/// <reference types="@testing-library/jest-dom" />
import { fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const inbox = vi.hoisted(() => ({ items: [] as unknown[] }))
const enqueue = vi.hoisted(() => vi.fn(() => 'save-1'))
vi.mock('@edforge/api-client/hooks', () => ({
  useApprovalsInbox: () => ({ data: { items: inbox.items } }),
  useStudentRecord: () => ({}),
}))
vi.mock('@edforge/api-client/save-queue', () => ({
  enqueueSave: enqueue,
  queuedSaves: () => [],
  registerSaveHandler: () => {},
  useWaitingSaves: () => [],
  retrySave: vi.fn(),
  discardSave: vi.fn(),
}))

import { StudentAsks } from '../StudentAsks'
import { resetDecisionsForTests } from '../decisions'

const ask = (id: string, studentName: string, approve = true) => ({
  id,
  kind: 'student_leave',
  studentLeave: { studentId: `s-${id}`, studentName, category: 'sick', fromDate: '2027-02-10', toDate: '2027-02-12', days: 3, requestedVia: 'guardian' },
  ...(approve ? { approve: { method: 'PATCH', path: `/x/${id}/approve` }, reject: { method: 'PATCH', path: `/x/${id}/reject` } } : {}),
})
const draw = () => render(
  <QueryClientProvider client={new QueryClient()}>
    <StudentAsks schoolId="s" today="2027-02-10" all="#decisions" />
  </QueryClientProvider>,
)

beforeEach(() => {
  resetDecisionsForTests()
  enqueue.mockClear()
  inbox.items = [ask('1', 'Zoe Morris'), ask('2', 'Brady Miller'), ask('3', 'Kyle Rivera'), ask('4', 'Not Mine', false)]
})

describe('StudentAsks', () => {
  it('decides the first two in place, names the rest and opens them all', () => {
    draw()
    expect(screen.getByText('3 student leave requests')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Approve 3 days' })).toHaveLength(2)
    expect(screen.getByText(/1 more: Kyle Rivera\./)).toBeInTheDocument()
    expect(screen.queryByText('Not Mine')).toBeNull()
    expect(screen.getByRole('link', { name: 'Open student leave' })).toHaveAttribute('href', '#decisions')
  })

  it('folds an approved row with Undo, and needs a note to decline', () => {
    draw()
    fireEvent.click(screen.getAllByRole('button', { name: 'Approve 3 days' })[0]!)
    expect(screen.getByRole('status')).toHaveTextContent('Approved Zoe Morris’s 3 days.')
    expect(screen.getByRole('button', { name: 'Undo' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Decline' }))
    expect(screen.getByRole('button', { name: 'Decline with this note' })).toBeDisabled()
  })
})
