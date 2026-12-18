/// <reference types="@testing-library/jest-dom" />
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'

vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o && 'n' in o ? `${k}:${String(o.n)}` : k), i18n: { language: 'en' } }),
}))

import { LeaveDecisionSheet } from '../LeaveDecisionSheet'
import type { StudentLeave } from '@edforge/api-client/school-life'

const WEEK = [0, 1, 2, 3, 4, 5]
const leave = {
  leaveId: 'l1',
  studentId: 's1',
  category: 'family',
  fromDate: '2026-12-21',
  toDate: '2026-12-23',
  status: 'pending',
  reason: 'Cousin’s wedding.',
  requestedAt: '2026-12-16T05:00:00.000Z',
  requestedVia: 'family',
  version: 3,
} as unknown as StudentLeave

function renderSheet(over: Partial<Parameters<typeof LeaveDecisionSheet>[0]> = {}) {
  const onDecide = vi.fn().mockResolvedValue(undefined)
  const onQueue = vi.fn()
  render(
    <LeaveDecisionSheet
      leave={leave}
      name="Aarav Sharma"
      classLine="Grade 9 A"
      today="2026-12-16"
      bs={false}
      schoolDays={WEEK}
      closed={new Map()}
      language="en"
      online
      onDecide={onDecide}
      onQueue={onQueue}
      onClose={() => undefined}
      {...over}
    />,
  )
  return { onDecide, onQueue }
}

describe('decide a student’s leave', () => {
  it('approves with the school-day count on the button', async () => {
    const { onDecide } = renderSheet()
    fireEvent.click(screen.getByRole('button', { name: 'leaveQueue.approve:3' }))
    await waitFor(() => expect(onDecide).toHaveBeenCalledWith(leave, { action: 'approve' }))
  })

  it('will not send a decline without a note', async () => {
    const { onDecide } = renderSheet()
    fireEvent.click(screen.getByRole('button', { name: 'leaveQueue.reject' }))
    fireEvent.click(screen.getByRole('button', { name: 'leaveQueue.rejectSend' }))
    expect(onDecide).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent('leaveQueue.noteRequired')
    fireEvent.change(screen.getByLabelText('leaveQueue.noteLabel'), { target: { value: 'Exams that week.' } })
    fireEvent.click(screen.getByRole('button', { name: 'leaveQueue.rejectSend' }))
    await waitFor(() => expect(onDecide).toHaveBeenCalledWith(leave, { action: 'reject', note: 'Exams that week.' }))
  })

  it('queues on the device when offline', () => {
    const { onDecide, onQueue } = renderSheet({ online: false })
    fireEvent.click(screen.getByRole('button', { name: 'leaveQueue.approve:3' }))
    expect(onDecide).not.toHaveBeenCalled()
    expect(onQueue).toHaveBeenCalledWith(leave, { action: 'approve' })
  })

  it('shows the latest with nothing to press after a stale 409', async () => {
    const err = Object.assign(new Error('x'), { response: { status: 409, data: { code: 'LEAVE_CHANGED' } } })
    renderSheet({ onDecide: vi.fn().mockRejectedValue(err) })
    fireEvent.click(screen.getByRole('button', { name: 'leaveQueue.approve:3' }))
    await waitFor(() => expect(screen.getByText('leaveQueue.stale')).toBeInTheDocument())
    expect(screen.queryByRole('button', { name: 'leaveQueue.approve:3' })).toBeNull()
  })

  it('offers no buttons when the reason is hidden from this viewer', () => {
    renderSheet({ leave: { ...leave, reason: undefined } as StudentLeave })
    expect(screen.queryByRole('button', { name: 'leaveQueue.approve:3' })).toBeNull()
    expect(screen.getByText('leaveQueue.whoDecides')).toBeInTheDocument()
  })
})
