/**
 * Export audit's dialog (#630), mocked at the API boundary: it reads the
 * picked school days (a day wider on the server) for this school, downloads a
 * CSV, sends one event type when one is picked, says when there is nothing,
 * and shows each refusal in plain words.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'

const h = vi.hoisted(() => ({ apiGet: vi.fn(), toast: vi.fn(), blobs: [] as Blob[] }))
vi.mock('@edforge/api-client', () => ({ apiGet: (...a: unknown[]) => h.apiGet(...a), apiPost: vi.fn(), apiDelete: vi.fn(), apiPatch: vi.fn(), apiPut: vi.fn() }))
vi.mock('sonner', () => ({ toast: { success: (...a: unknown[]) => h.toast(...a), error: vi.fn() } }))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k} ${JSON.stringify(o)}` : k), i18n: { language: 'en' } }),
}))

import { AuditExportDialog } from '../AuditExportDialog'

const USER = '11111111-2222-4333-8444-555555555555'
const settings = { calendarSystem: 'gregorian', timezone: 'Asia/Kathmandu', dateFormat: 'YYYY-MM-DD', locale: 'en-US' } as ResolvedSettings
const onClose = vi.fn()
const renderDialog = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>
      <AuditExportDialog schoolId="school-1" settings={settings} today="2026-11-24" onClose={onClose} />
    </QueryClientProvider>,
  )
const envelope = (status: number, code?: string) => ({
  response: { status, data: { statusCode: status, errorCode: 'FORBIDDEN', ...(code ? { code } : {}), message: 'raw server text', timestamp: '2026-11-24T00:00:00Z', path: '/x' } },
})
const auditCalls = () => h.apiGet.mock.calls.filter((c) => c[0] === '/finance/audit/bulk-export').map((c) => c[1])

beforeEach(() => {
  h.apiGet.mockReset()
  h.toast.mockReset()
  onClose.mockReset()
  h.blobs = []
  URL.createObjectURL = vi.fn((b: Blob) => {
    h.blobs.push(b)
    return 'blob:audit'
  })
  URL.revokeObjectURL = vi.fn()
})
afterEach(cleanup)

describe('AuditExportDialog', () => {
  it('reads the last 30 school days for this school and downloads them as a neutralised CSV', async () => {
    h.apiGet.mockImplementation((url: string) =>
      url === '/finance/audit/bulk-export'
        ? Promise.resolve({ items: [{ eventId: 'e-1', eventType: 'finance.bulk_export.url_minted', occurredAt: '2026-11-20T05:00:00.000Z', operatorId: USER, schoolId: 'school-1', userAgent: '=cmd|calc' }], hasMore: false })
        : Promise.resolve({ userId: USER, displayName: 'Kamala' }),
    )
    renderDialog()
    fireEvent.click(screen.getByRole('button', { name: 'overviewPage.audit.download' }))
    await waitFor(() => expect(onClose).toHaveBeenCalled())

    expect(auditCalls()).toEqual([{ from: '2026-10-25', to: '2026-11-25', schoolId: 'school-1', limit: 200 }])
    const csv = await h.blobs[0]!.text()
    expect(csv.split('\n')[1]).toBe("2026-11-20T05:00:00.000Z,2026-11-20,10:45,PDF download link issued,finance.bulk_export.url_minted,Kamala,11111111-2222-4333-8444-555555555555,,,,,,,'=cmd|calc")
    expect(h.toast).toHaveBeenCalledWith('overviewPage.audit.done')
  })

  it('sends the picked activity as the event type, and says when the days hold nothing', async () => {
    h.apiGet.mockResolvedValue({ items: [], hasMore: false })
    renderDialog()
    const kind = screen.getByRole('combobox', { name: 'overviewPage.audit.kind' })
    fireEvent.change(kind, { target: { value: 'agreementBypassed' } })
    expect(kind).toHaveDisplayValue(/overviewPage\.audit\.kinds\.agreementBypassed/)
    fireEvent.click(screen.getByRole('button', { name: 'overviewPage.audit.download' }))

    expect(await screen.findByText('overviewPage.audit.none')).toBeInTheDocument()
    expect(auditCalls()[0]).toMatchObject({ eventType: 'finance.agreement.bypassed', schoolId: 'school-1' })
    expect(h.blobs).toHaveLength(0)
    expect(onClose).not.toHaveBeenCalled()
  })

  it.each([
    [envelope(403, 'FINANCE_STAFF_REQUIRED'), 'overviewPage.audit.staffOnly'],
    [envelope(403), 'overviewPage.audit.forbidden'],
    [envelope(404), 'overviewPage.audit.noSchool'],
    [{ response: { status: 500 } }, 'overviewPage.audit.failed'],
  ])('shows a refusal in plain words (%#)', async (error, text) => {
    h.apiGet.mockRejectedValue(error)
    renderDialog()
    fireEvent.click(screen.getByRole('button', { name: 'overviewPage.audit.download' }))
    expect(await screen.findByText(text)).toBeInTheDocument()
    expect(h.blobs).toHaveLength(0)
  })
})
