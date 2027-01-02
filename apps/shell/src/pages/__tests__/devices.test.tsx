import '@testing-library/jest-dom/vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { initI18n } from '@edforge/i18n'
import { PERSONAS, SCHOOLS } from '@/test/personas'
import { useAppStore } from '@/stores/app.store'
import { useAuthStore } from '@/stores/auth.store'
import DevicesPage from '../DevicesPage'

const api = vi.hoisted(() => ({ apiGet: vi.fn(), apiPatch: vi.fn(), apiPost: vi.fn() }))
const flag = vi.hoisted(() => ({ on: true }))
vi.mock('@edforge/api-client/features', async (original) => ({ ...(await original<object>()), useFeatureSwitches: () => ({ status: 'ready', isOn: () => flag.on }) }))
vi.mock('@tanstack/react-router', async (original) => ({ ...(await original<object>()), Link: ({ children }: { children: string }) => <a href="/gate">{children}</a> }))
vi.mock('@edforge/api-client', async (original) => ({ ...(await original<object>()), ...api }))
vi.mock('@/hooks/useSchoolChoices', () => ({ useSchoolChoices: () => ({ activeSchool: { name: 'Alder Ridge School' }, schools: [], isLoading: false }) }))

const READER = {
  schoolId: SCHOOLS.scoggins.id, deviceId: 'd1', label: 'Back gate reader', location: 'Back gate', accepts: ['rfid_card'], status: 'active',
  keyHint: 'x', keyIssuedAt: '2027-02-01T17:00:00.000Z', createdAt: '2027-02-01T17:00:00.000Z', createdBy: '0a1b2c3d-0000-4000-8000-000000000001', updatedAt: '2027-02-01T17:00:00.000Z', updatedBy: '0a1b2c3d-0000-4000-8000-000000000001', version: 3,
}
const SECRET = 'edd_TESTONLYnotARealKey0000000000000000000000'

const client = () => new QueryClient({ defaultOptions: { queries: { retry: false } } })
const show = (user: (typeof PERSONAS)[keyof typeof PERSONAS], queries = client()) => {
  useAuthStore.setState({ user })
  useAppStore.setState({ activeSchoolId: SCHOOLS.scoggins.id })
  render(
    <QueryClientProvider client={queries}>
      <DevicesPage />
    </QueryClientProvider>,
  )
  return queries
}
const answer = (items: unknown[]) => api.apiGet.mockImplementation(async (path: string) => (path.startsWith('/users/') ? { displayName: 'Rachel Bennett' } : { items }))

describe('attendance devices', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })
  beforeEach(() => {
    flag.on = true
    api.apiGet.mockReset()
    api.apiPatch.mockReset().mockResolvedValue({ ...READER, status: 'retired' })
    api.apiPost.mockReset().mockResolvedValue({ device: { ...READER, deviceId: 'd2', label: 'Library reader' }, deviceKey: SECRET })
    answer([READER, { ...READER, deviceId: 'd0', label: 'Old library reader', location: 'Library door', status: 'retired' }])
  })

  it('a failed read says so, and never that there are no devices', async () => {
    api.apiGet.mockRejectedValue(new Error('network'))
    show(PERSONAS.orgAdmin)
    expect(await screen.findByRole('button', { name: /try again/i })).toBeInTheDocument()
    expect(screen.queryByText('A reader shows here like this')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Add a device' })).not.toBeInTheDocument()
  })

  it('lists the devices in use, and revoking one retires it', async () => {
    show(PERSONAS.orgAdmin)
    expect(await screen.findByText('Back gate reader')).toBeInTheDocument()
    expect(await screen.findByText(/added by Rachel Bennett/)).toBeInTheDocument()
    expect(screen.queryByText('Old library reader')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'More for Back gate reader' }))
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Revoke reader' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Revoke reader' }))
    await waitFor(() => expect(api.apiPatch).toHaveBeenCalledWith('/academics/devices/d1', { schoolId: SCHOOLS.scoggins.id, version: 3, status: 'retired' }))
  })

  it('a new key is shown to the person and kept in no cache', async () => {
    const queries = show(PERSONAS.orgAdmin)
    fireEvent.click(await screen.findByRole('button', { name: 'Add a device' }))
    fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'Library reader' } })
    fireEvent.click(screen.getByRole('radio', { name: 'Library door' }))
    fireEvent.click(screen.getByRole('button', { name: 'Add reader and show its key' }))
    const key = await screen.findByRole('group', { name: 'Device key' })
    expect(key.textContent?.replace(/\s/g, '')).toBe(SECRET)
    await waitFor(() => {
      const kept = [...queries.getMutationCache().getAll().map((m) => m.state), ...queries.getQueryCache().getAll().map((q) => q.state.data)]
      expect(JSON.stringify(kept)).not.toContain(SECRET)
    })
  })

  it('switched off says so and reads nothing', () => {
    flag.on = false
    show(PERSONAS.orgAdmin)
    expect(screen.getByRole('status')).toBeInTheDocument()
    expect(api.apiGet).not.toHaveBeenCalled()
  })

  it('someone who is not the organization admin is refused, and nothing is read', () => {
    show(PERSONAS.principal)
    expect(screen.getByText('Attendance devices are for the organization admin')).toBeInTheDocument()
    expect(api.apiGet).not.toHaveBeenCalled()
  })
})
