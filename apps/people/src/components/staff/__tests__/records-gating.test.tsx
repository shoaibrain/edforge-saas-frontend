/**
 * The profile's "Leave and records" tab reads for everyone who can open a
 * profile, but only a school admin acts on it: approve, turn down, cancel,
 * and add or change credentials and trainings (F-13,
 * persona findings #1 and #13). The leave board gates deciding the same way.
 */
import '@testing-library/jest-dom/vitest'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { initI18n } from '@edforge/i18n'

vi.mock('../../../lib/api', () => ({ apiGet: vi.fn(), apiPost: vi.fn(), apiPatch: vi.fn(), apiPut: vi.fn(), apiDelete: vi.fn() }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn(), info: vi.fn() } }))

import { apiGet } from '../../../lib/api'
import { LeaveManagement } from '../LeaveManagement'
import { CredentialsSection } from '../CredentialsSection'
import { TrainingsSection } from '../TrainingsSection'

const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10)
const leave = (id: string, status: string, start: number, end = start) => ({ leaveId: id, staffId: 'staff-1', staffName: 'Gita Dahal', leaveType: 'sick', status, startDate: day(start), endDate: day(end), totalDays: end - start + 1, durationType: 'full_day', createdAt: `${day(-1)}T08:00:00.000Z` })
const requests = [leave('lv-taken', 'approved', -10), leave('lv-1', 'pending', 5), leave('lv-ok', 'approved', 8, 9)]
const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6]

function wrap(ui: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>)
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
  ;(apiGet as ReturnType<typeof vi.fn>).mockImplementation(async (url: string) => {
    if (url.endsWith('/leave')) return { items: requests }
    if (url.endsWith('/credentials')) return { items: [{ credentialId: 'c-1', name: 'Teaching licence' }] }
    if (url.endsWith('/trainings')) return { items: [{ trainingId: 't-1', trainingTitle: 'First aid' }] }
    return {}
  })
})

describe('LeaveManagement on the profile', () => {
  const props = { staffId: 'staff-1', firstName: 'Gita', yearStart: day(-30), schoolDays: EVERY_DAY }

  it('says how much of the year Gita has been away, and what is coming', async () => {
    wrap(<LeaveManagement {...props} />)
    expect(await screen.findByRole('heading', { name: 'Gita has been away 1 school day this year. 2 more are approved, and 1 is waiting for an answer.' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /Days away/ })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Coming up' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Earlier this year' })).toBeInTheDocument()
  })

  it('shows a viewer who is not an admin the requests, with no Approve, Turn down or Cancel leave', async () => {
    wrap(<LeaveManagement {...props} />)
    expect(await screen.findByText('Waiting')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Approve/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Turn down/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cancel leave' })).not.toBeInTheDocument()
  })

  it('gives an admin the answers in the waiting row and Cancel leave on approved leave ahead', async () => {
    wrap(<LeaveManagement {...props} canDecide />)
    expect(await screen.findByRole('button', { name: "Approve Gita's leave" })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: "Turn down Gita's leave" })).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Cancel leave' })).toHaveLength(1)
  })
})

describe('Credentials and trainings on the profile', () => {
  it('read only for a viewer who is not an admin', async () => {
    wrap(<><CredentialsSection staffId="staff-1" /><TrainingsSection staffId="staff-1" /></>)
    expect(await screen.findByRole('heading', { name: 'Teaching licence' })).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'First aid' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Add Credential/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Add Training/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Edit|Delete/ })).not.toBeInTheDocument()
  })

  it('an admin can add, edit and delete, each button named', async () => {
    wrap(<><CredentialsSection staffId="staff-1" canManage /><TrainingsSection staffId="staff-1" canManage /></>)
    expect(await screen.findByRole('button', { name: 'Add Credential' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add Training' })).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Edit training' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Delete training' })).toBeInTheDocument()
  })
})
