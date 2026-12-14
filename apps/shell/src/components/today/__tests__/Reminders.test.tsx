import { beforeAll, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'

const api = vi.hoisted(() => ({ get: vi.fn() }))
vi.mock('../../../lib/api', () => ({ apiGet: api.get }))
vi.mock('../../../lib/shell-context', () => ({ useSettings: () => ({ calendarSystem: 'gregorian' }) }))

import { RemindersSection } from '../Reminders'

beforeAll(async () => {
  await initI18n('en')
})

const view = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RemindersSection schoolId="s1" phone={false} />
    </QueryClientProvider>,
  )

describe('RemindersSection', () => {
  it('asks for reminders only and lists them', async () => {
    api.get.mockResolvedValue({ items: [{ sendId: 'a', subject: 'Attendance not marked', body: '', sentAt: '2026-12-14T05:00:00Z', reminder: { reason: 'attendance_not_marked', date: '2026-12-14' } }, { sendId: 'b', subject: 'Plain message', body: '', sentAt: '' }] })
    view()
    expect(await screen.findByText('Attendance not marked')).toBeTruthy()
    expect(screen.queryByText('Plain message')).toBeNull()
    expect(api.get.mock.calls[0]![1]).toEqual({ schoolId: 's1', kind: 'reminder' })
  })

  it('shows nothing when the read fails', async () => {
    api.get.mockRejectedValue(new Error('no'))
    const { container } = view()
    await new Promise((r) => setTimeout(r, 50))
    expect(container.textContent).toBe('')
  })
})
