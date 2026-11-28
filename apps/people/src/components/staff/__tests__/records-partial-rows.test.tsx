/**
 * Records tab with partial rows: `GET /staff/{id}/credentials` and
 * `/trainings` can return rows missing fields the DTO calls required (a QA
 * script wrote some). Each card must render with fallbacks instead of
 * throwing, and a tab that does throw is caught by the profile's
 * TabErrorBoundary instead of blanking the whole profile.
 */
import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { initI18n } from '@edforge/i18n'

vi.mock('../../../lib/api', () => ({ apiGet: vi.fn(), apiPost: vi.fn(), apiPatch: vi.fn(), apiPut: vi.fn(), apiDelete: vi.fn() }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn(), info: vi.fn() } }))

import { apiGet } from '../../../lib/api'
import { CredentialsSection } from '../CredentialsSection'
import { TrainingsSection } from '../TrainingsSection'
import { TabErrorBoundary } from '../../profile/TabErrorBoundary'

const mock = (fn: unknown) => fn as ReturnType<typeof vi.fn>

function wrap(ui: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>)
}

let credentials: unknown[] = []
let trainings: unknown[] = []

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
  credentials = []
  trainings = []
  mock(apiGet).mockImplementation(async (url: string) => {
    if (url.endsWith('/credentials')) return { items: credentials }
    if (url.endsWith('/trainings')) return { items: trainings }
    return {}
  })
})

describe('CredentialsSection with partial rows', () => {
  it('renders a credential with no type, issue date or name', async () => {
    credentials = [{ credentialId: 'cred-1', staffId: 'staff-1', credentialIdentifier: 'QA-1' }]
    wrap(<CredentialsSection staffId="staff-1" />)

    // No name and no type → "Credential"; the type badge reads "Other".
    expect(await screen.findByRole('heading', { name: 'Credential' })).toBeInTheDocument()
    expect(screen.getByText('Other')).toBeInTheDocument()
    expect(screen.getByText('QA-1')).toBeInTheDocument()
    // No issuance date → no "Issued …" line at all.
    expect(screen.queryByText(/^Issued/)).not.toBeInTheDocument()
    // Missing verification status falls back to pending.
    expect(screen.getByText('Pending')).toBeInTheDocument()
  })

  it('names an unnamed credential after its type', async () => {
    credentials = [{ credentialId: 'cred-2', credentialTypeDescriptor: 'teaching_license', gradeLevels: [null, 'grade_1'] }]
    wrap(<CredentialsSection staffId="staff-1" />)

    expect(await screen.findByRole('heading', { name: 'Teaching License' })).toBeInTheDocument()
    expect(screen.getByText('Grade 1')).toBeInTheDocument()
  })

  it('still renders a complete credential as before', async () => {
    credentials = [{
      credentialId: 'cred-3',
      credentialIdentifier: 'TL-9',
      credentialTypeDescriptor: 'license',
      credentialFieldDescriptor: 'mathematics',
      name: 'State Teaching License',
      issuanceDate: '2024-04-01',
      issuingOrganization: 'Teacher Service Commission',
      verificationStatus: 'verified',
    }]
    wrap(<CredentialsSection staffId="staff-1" />)

    expect(await screen.findByRole('heading', { name: 'State Teaching License' })).toBeInTheDocument()
    expect(screen.getByText('License')).toBeInTheDocument()
    expect(screen.getByText('Mathematics')).toBeInTheDocument()
    expect(screen.getByText('Verified')).toBeInTheDocument()
    expect(screen.getByText(/^Issued /)).toBeInTheDocument()
  })
})

describe('TrainingsSection with partial rows', () => {
  it('renders a training with no type, title, dates or hours', async () => {
    trainings = [{ trainingId: 'tr-1', staffId: 'staff-1', status: 'completed' }]
    wrap(<TrainingsSection staffId="staff-1" />)

    const heading = await screen.findByRole('heading', { name: 'Other' })
    const card = heading.closest('div.group') as HTMLElement
    expect(within(card).getAllByText('Other')).toHaveLength(2) // title fallback + type badge
    expect(within(card).getByText('Completed')).toBeInTheDocument()
    expect(within(card).queryByText(/h$/)).not.toBeInTheDocument()
    expect(screen.getByText(/0h completed/)).toBeInTheDocument()
  })

  it('sorts rows that lack a start date without throwing', async () => {
    trainings = [
      { trainingId: 'tr-2', trainingTitle: 'First aid', trainingType: 'safety', startDate: '2025-01-10', durationHours: 6, status: 'completed' },
      { trainingId: 'tr-3', trainingTitle: 'No date' },
    ]
    wrap(<TrainingsSection staffId="staff-1" />)

    expect(await screen.findByRole('heading', { name: 'First aid' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'No date' })).toBeInTheDocument()
    expect(screen.getByText('6h')).toBeInTheDocument()
  })
})

describe('TabErrorBoundary', () => {
  function Thrower({ fail }: { fail: boolean }) {
    if (fail) throw new Error("Cannot read properties of undefined (reading 'split')")
    return <p>Tab content</p>
  }

  function Harness({ onRetry }: { onRetry: () => void }) {
    const [fail, setFail] = useState(true)
    return (
      <div>
        <p>Profile header</p>
        <button type="button" onClick={() => setFail(false)}>fix data</button>
        <TabErrorBoundary onRetry={onRetry}>
          <Thrower fail={fail} />
        </TabErrorBoundary>
      </div>
    )
  }

  it('catches a thrown tab, keeps the rest of the profile, and retries', async () => {
    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => {})
    const onRetry = vi.fn()
    const user = userEvent.setup()
    render(<Harness onRetry={onRetry} />)

    const alert = screen.getByRole('alert')
    expect(within(alert).getByText("This section couldn't be shown")).toBeInTheDocument()
    expect(screen.getByText('Profile header')).toBeInTheDocument()
    expect(screen.queryByText('Tab content')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'fix data' }))
    await user.click(within(alert).getByRole('button', { name: 'Try again' }))

    expect(onRetry).toHaveBeenCalledTimes(1)
    expect(screen.getByText('Tab content')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    errorLog.mockRestore()
  })
})
