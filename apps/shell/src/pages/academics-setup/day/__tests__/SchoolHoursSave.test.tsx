import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'

const svc = vi.hoisted(() => ({ read: vi.fn(), write: vi.fn() }))

vi.mock('@/services/tenant.service', () => ({ tenantService: { getSchoolConfiguration: svc.read, updateSchoolConfiguration: svc.write } }))
vi.mock('@/hooks/useBellSchedules', () => ({ useBellSchedules: () => ({ data: { items: [] } }) }))
vi.mock('@/lib/shell-context', () => ({
  useActiveSchool: () => ({ activeSchoolId: 'school-hill' }),
  useSettings: () => ({ timezone: 'Asia/Kathmandu' }),
}))

import { useAuthStore } from '@/stores/auth.store'
import { SchoolHoursCard } from '../SchoolHours'

beforeAll(async () => {
  await initI18n().changeLanguage('en')
  useAuthStore.setState({ user: { globalRole: 'TenantAdmin' } as never })
})
afterAll(() => vi.clearAllMocks())

describe('school hours', () => {
  it('asks before writing over a time someone else saved, and writes nothing', async () => {
    const opened = { startTime: '09:00', endTime: '15:00', periodDuration: 45 }
    svc.read.mockResolvedValue(opened)
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <SchoolHoursCard canEdit />
      </QueryClientProvider>,
    )
    await screen.findByText(/9:00/)
    fireEvent.click(screen.getByRole('button', { name: /edit|change/i }))
    fireEvent.change(document.querySelector('input[type="time"]') as HTMLInputElement, { target: { value: '08:00' } })
    svc.read.mockResolvedValue({ ...opened, startTime: '10:00' })
    fireEvent.click(screen.getByRole('button', { name: /^Save/ }))

    expect(await screen.findByRole('button', { name: 'Save mine' })).toBeInTheDocument()
    expect(svc.write).not.toHaveBeenCalled()
  })
})
