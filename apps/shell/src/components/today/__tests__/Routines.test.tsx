import { beforeAll, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'

const api = vi.hoisted(() => ({ get: vi.fn() }))
vi.mock('../../../lib/api', () => ({ apiGet: api.get }))
vi.mock('@edforge/date-utils', async () => ({ ...(await vi.importActual<object>('@edforge/date-utils')), useSchoolToday: () => '2026-12-14' }))

import { RoutinesSection } from '../Routines'

beforeAll(async () => {
  await initI18n('en')
})

const view = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RoutinesSection schoolId="s1" phone={false} />
    </QueryClientProvider>,
  )

describe('RoutinesSection', () => {
  it("reads today's routines by date and lists the blocks", async () => {
    api.get.mockResolvedValue({ items: [{ routineId: 'r1', blocks: [{ name: 'Assembly', startTime: '09:50', endTime: '10:10', kind: 'other' }, { name: 'Tiffin', startTime: '12:00', endTime: '12:30', kind: 'meal' }] }] })
    view()
    expect(await screen.findByText('Assembly')).toBeTruthy()
    expect(screen.getByText('Tiffin')).toBeTruthy()
    expect(api.get.mock.calls[0]![0]).toBe('/schools/s1/bell-schedules')
    expect(api.get.mock.calls[0]![1]).toEqual({ kind: 'routine', date: '2026-12-14' })
  })

  it('shows nothing when the read fails', async () => {
    api.get.mockRejectedValue(new Error('no'))
    const { container } = view()
    await new Promise((r) => setTimeout(r, 50))
    expect(container.textContent).toBe('')
  })
})
