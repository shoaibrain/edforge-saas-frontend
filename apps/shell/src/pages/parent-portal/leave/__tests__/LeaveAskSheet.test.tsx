/// <reference types="@testing-library/jest-dom" />
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'

vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o && 'n' in o ? `${k}:${String(o.n)}` : k), i18n: { language: 'en' } }),
}))

import { LeaveAskSheet } from '../LeaveAskSheet'

// Sunday to Friday school; 2026-12-25 (Friday) is Christmas, 2026-12-26 a Saturday.
const WEEK = [0, 1, 2, 3, 4, 5]
const CLOSED = new Map([['2026-12-25', { name: 'Christmas' }]])

function renderSheet(over: Partial<Parameters<typeof LeaveAskSheet>[0]> = {}) {
  const onSend = vi.fn().mockResolvedValue(undefined)
  const onQueue = vi.fn()
  render(
    <LeaveAskSheet
      childFirstName="Aarav"
      today="2026-12-16"
      bs={false}
      schoolDays={WEEK}
      closed={CLOSED}
      language="en"
      online
      onSend={onSend}
      onQueue={onQueue}
      onClose={() => undefined}
      {...over}
    />,
  )
  return { onSend, onQueue }
}

const dayButton = (n: number) => screen.getAllByRole('button').find((b) => b.getAttribute('aria-label')?.match(new RegExp(`^\\w+ ${n}(,|$)`)))!

function fill() {
  fireEvent.click(screen.getByRole('radio', { name: 'leave.kinds.family' }))
  fireEvent.click(dayButton(24))
  fireEvent.click(dayButton(27))
  fireEvent.change(screen.getByLabelText('leave.reason'), { target: { value: 'Cousin’s wedding in Pokhara.' } })
}

describe('ask for a child’s leave', () => {
  it('counts school days only and names the button by them', () => {
    renderSheet()
    fill()
    expect(screen.getByText('leave.schoolDays:2')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'leave.askDays:2' })).toBeInTheDocument()
  })

  it('sends the contract body', async () => {
    const { onSend } = renderSheet()
    fill()
    fireEvent.click(screen.getByRole('button', { name: 'leave.askDays:2' }))
    await waitFor(() => expect(onSend).toHaveBeenCalledWith({ category: 'family', from: '2026-12-24', to: '2026-12-27', reason: 'Cousin’s wedding in Pokhara.' }))
  })

  it('says what is missing instead of sending', () => {
    const { onSend } = renderSheet()
    fireEvent.click(screen.getByRole('button', { name: 'leave.askButton' }))
    expect(screen.getByText('leave.errors.kind')).toBeInTheDocument()
    expect(screen.getByText('leave.errors.days')).toBeInTheDocument()
    expect(screen.getByText('leave.errors.reason')).toBeInTheDocument()
    expect(onSend).not.toHaveBeenCalled()
  })

  it('keeps the ask on the device when offline', () => {
    const { onSend, onQueue } = renderSheet({ online: false })
    fill()
    expect(screen.getByText('leave.offline')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'leave.askDays:2' }))
    expect(onQueue).toHaveBeenCalledWith({ category: 'family', from: '2026-12-24', to: '2026-12-27', reason: 'Cousin’s wedding in Pokhara.' })
    expect(onSend).not.toHaveBeenCalled()
  })

  it('shows the server’s overlap answer in place', async () => {
    const onSend = vi.fn().mockRejectedValue(Object.assign(new Error('x'), { response: { status: 409, data: { code: 'LEAVE_OVERLAPS', message: 'x' } } }))
    renderSheet({ onSend })
    fill()
    fireEvent.click(screen.getByRole('button', { name: 'leave.askDays:2' }))
    expect(await screen.findByText('leave.errors.overlaps')).toBeInTheDocument()
  })
})
