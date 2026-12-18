/**
 * The profile's "Leave and records" tab reads for everyone who can open a
 * profile, but only a school admin acts on it: approve, turn down, cancel,
 * request, export, and add or change credentials and trainings (F-13,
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

const pending = { leaveId: 'lv-1', staffId: 'staff-1', leaveType: 'sick', status: 'pending', startDate: '2026-12-01', endDate: '2026-12-01', totalDays: 1, durationType: 'full_day' }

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
    if (url.endsWith('/leave')) return { items: [pending] }
    if (url.endsWith('/credentials')) return { items: [{ credentialId: 'c-1', name: 'Teaching licence' }] }
    if (url.endsWith('/trainings')) return { items: [{ trainingId: 't-1', trainingTitle: 'First aid' }] }
    return {}
  })
})

describe('LeaveManagement on the profile', () => {
  it('shows a viewer who is not an admin the requests, with no Approve, Reject, Cancel or Request Leave', async () => {
    wrap(<LeaveManagement staffId="staff-1" staffName="Gita Dahal" />)
    expect(await screen.findByText('Pending')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Reject' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Request Leave/ })).not.toBeInTheDocument()
  })

  it('gives an admin the decisions and Request Leave', async () => {
    wrap(<LeaveManagement staffId="staff-1" staffName="Gita Dahal" canDecide />)
    expect(await screen.findByRole('button', { name: 'Approve' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reject' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Request Leave/ })).toBeInTheDocument()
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
