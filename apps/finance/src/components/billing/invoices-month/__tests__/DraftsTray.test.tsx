/**
 * The drafts tray on Invoices (#630), mocked at the API boundary: the count
 * is the server's (`draftTotals` on the year's summary), the ages come from
 * the year's invoices, and Cancel old drafts runs the server's dry run first,
 * then cancels only once confirmed. Refusals come back as real envelopes.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within, cleanup } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import en from '@edforge/i18n/locales/en/payments.json'

const h = vi.hoisted(() => ({
  apiGet: vi.fn(),
  apiPost: vi.fn(),
  canEdit: true,
}))

vi.mock('@edforge/api-client', () => ({
  api: { get: vi.fn() },
  apiGet: (...a: unknown[]) => h.apiGet(...a),
  apiPost: (...a: unknown[]) => h.apiPost(...a),
  apiPut: vi.fn(),
  apiPatch: vi.fn(),
  apiDelete: vi.fn(),
  apiPostWithStatus: vi.fn(),
}))
vi.mock('@edforge/abac', () => ({ usePermission: (action: string, resource: string) => action === 'edit' && resource === 'billing' && h.canEdit }))
vi.mock('@edforge/i18n', () => {
  const t = (key: string, options: Record<string, unknown> = {}) => {
    const parts = key.split('.')
    const leaf = parts.pop() as string
    const parent = parts.reduce<Record<string, unknown>>((node, part) => ((node?.[part] as Record<string, unknown>) ?? {}), en as Record<string, unknown>)
    const plural = typeof options.count === 'number' ? parent[`${leaf}_${options.count === 1 ? 'one' : 'other'}`] : undefined
    const text = (plural ?? parent[leaf]) as unknown
    if (typeof text !== 'string') return key
    return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(options[name]))
  }
  return { useTranslation: () => ({ t, i18n: { language: 'en' } }) }
})

import { DraftsTray } from '../DraftsTray'

const SUMMARY_URL = '/finance/schools/school-1/dashboard/summary'
const CANCEL_URL = '/finance/schools/school-1/invoices/bulk-cancel-drafts'
const summary = (count: number, extra: Record<string, unknown> = {}) => ({ draftTotals: { count, amount: count * 1500 }, truncated: false, ...extra })
const draft = (createdAt: string) => ({ status: 'draft' as const, createdAt })
const INVOICES = [
  draft('2026-11-18T04:00:00.000Z'),
  draft('2026-11-01T04:00:00.000Z'),
  draft('2026-10-01T04:00:00.000Z'),
  draft('2026-07-01T04:00:00.000Z'),
  { status: 'issued' as const, createdAt: '2026-05-01T04:00:00.000Z' },
]
const SAMPLE = Array.from({ length: 10 }, (_, i) => `INV-420-${String(i + 1).padStart(4, '0')}`)
const envelope = (status: number, code?: string) => ({
  response: { status, data: { statusCode: status, errorCode: 'Forbidden', ...(code && { code }), message: 'raw server text', timestamp: 't', path: CANCEL_URL } },
})

function renderTray() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  const invalidate = vi.spyOn(client, 'invalidateQueries')
  render(
    <QueryClientProvider client={client}>
      <DraftsTray schoolId="school-1" yearName="2083-academic-year" yearLabel="2083" invoices={INVOICES} schoolToday="2026-11-20" timeZone="Asia/Kathmandu" money={(n) => `Rs ${n}`} />
    </QueryClientProvider>,
  )
  return { invalidate }
}

const dialog = () => screen.getByRole('dialog')
const openDialog = async () => {
  fireEvent.click(await screen.findByRole('button', { name: 'Cancel old drafts…' }))
  return screen.findByRole('dialog')
}

beforeEach(() => {
  h.canEdit = true
  h.apiGet.mockReset().mockImplementation((url: string) => (url === SUMMARY_URL ? Promise.resolve(summary(14)) : Promise.reject(new Error(`unexpected GET ${url}`))))
  h.apiPost.mockReset()
})
afterEach(cleanup)

describe('Drafts tray', () => {
  it("counts the year's drafts from the server summary and ages them from the year's invoices", async () => {
    renderTray()
    expect(await screen.findByRole('heading', { name: '14 drafts in 2083, not sent' })).toBeTruthy()
    expect(h.apiGet).toHaveBeenCalledWith(SUMMARY_URL, { academicYear: '2083-academic-year' })
    expect(screen.getByText('Worth Rs 21000 · Oldest made 142 days ago')).toBeTruthy()
    const ages = screen.getByRole('list', { name: 'Drafts by age' })
    expect(within(ages).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['7+ days old: 3', '30+ days old: 2', '90+ days old: 1'])
  })

  it('says when there are no drafts and offers no cancel', async () => {
    h.apiGet.mockResolvedValue(summary(0))
    renderTray()
    expect(await screen.findByRole('heading', { name: 'No drafts in 2083.' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Cancel old drafts…' })).toBeNull()
  })

  it('says a count from part of the year is partial', async () => {
    h.apiGet.mockResolvedValue(summary(14, { truncated: true }))
    renderTray()
    expect(await screen.findByText(/Counted from part of the year's invoices/)).toBeTruthy()
  })

  it('a failed count offers Try again', async () => {
    h.apiGet.mockRejectedValueOnce(envelope(500)).mockResolvedValueOnce(summary(2))
    renderTray()
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: '2 drafts in 2083, not sent' })).toBeTruthy()
  })

  it('someone who may not edit billing sees the drafts but not Cancel old drafts', async () => {
    h.canEdit = false
    renderTray()
    await screen.findByRole('heading', { name: '14 drafts in 2083, not sent' })
    expect(screen.queryByRole('button', { name: 'Cancel old drafts…' })).toBeNull()
  })
})

describe('Cancel old drafts', () => {
  it('dry run, then confirm, then the result; the lists and summary refresh only after the real run', async () => {
    const { invalidate } = renderTray()
    await openDialog()
    fireEvent.click(within(dialog()).getByRole('radio', { name: '90 days old' }))
    h.apiPost.mockResolvedValueOnce({ matched: 12, cancelled: 0, dryRun: true, sample: SAMPLE })
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Check what matches' }))

    expect(await within(dialog()).findByText('12 drafts are cancelled')).toBeTruthy()
    expect(h.apiPost).toHaveBeenCalledWith(CANCEL_URL, { olderThanDays: 90, academicYear: '2083-academic-year', dryRun: true })
    expect(within(dialog()).getByText(`${SAMPLE.join(', ')} and 2 more`)).toBeTruthy()
    expect(within(dialog()).getByText('Drafts in 2083 at least 90 days old')).toBeTruthy()
    expect(within(dialog()).getByText(/Every draft that matches is cancelled, not only the ones listed/)).toBeTruthy()
    expect(invalidate).not.toHaveBeenCalled()

    const apply = within(dialog()).getByRole('button', { name: 'Cancel 12 drafts' }) as HTMLButtonElement
    expect(apply.disabled).toBe(true)
    fireEvent.click(within(dialog()).getByRole('checkbox', { name: "I understand 12 drafts are cancelled and can't be brought back." }))
    expect(apply.disabled).toBe(false)

    h.apiPost.mockResolvedValueOnce({ matched: 12, cancelled: 11, dryRun: false, sample: SAMPLE })
    fireEvent.click(apply)
    expect(await within(dialog()).findByText('11 drafts cancelled')).toBeTruthy()
    expect(h.apiPost).toHaveBeenLastCalledWith(CANCEL_URL, { olderThanDays: 90, academicYear: '2083-academic-year', dryRun: false })
    expect(within(dialog()).getByText(/1 more matched but was left as it is/)).toBeTruthy()
    const keys = invalidate.mock.calls.map((c) => JSON.stringify(c[0]?.queryKey))
    expect(keys).toEqual(expect.arrayContaining([JSON.stringify(['payments', 'invoices', 'school-1']), JSON.stringify(['payments', 'dashboard', 'school-1'])]))
  })

  it('another age must be a whole number of days, and is what the dry run sends', async () => {
    renderTray()
    await openDialog()
    fireEvent.click(within(dialog()).getByRole('radio', { name: 'Another age' }))
    const check = within(dialog()).getByRole('button', { name: 'Check what matches' }) as HTMLButtonElement
    const days = within(dialog()).getByLabelText(/Days old/)
    fireEvent.change(days, { target: { value: '0' } })
    expect(within(dialog()).getByText('Enter a whole number of days, 1 or more.')).toBeTruthy()
    expect(check.disabled).toBe(true)
    fireEvent.change(days, { target: { value: '45' } })
    expect(check.disabled).toBe(false)
    h.apiPost.mockResolvedValueOnce({ matched: 1, cancelled: 0, dryRun: true, sample: ['INV-420-0001'] })
    fireEvent.click(check)
    expect(await within(dialog()).findByText('1 draft is cancelled')).toBeTruthy()
    expect(within(dialog()).getByText('INV-420-0001')).toBeTruthy()
    expect(h.apiPost).toHaveBeenCalledWith(CANCEL_URL, { olderThanDays: 45, academicYear: '2083-academic-year', dryRun: true })
  })

  it('nothing old enough: says so, asks for no confirm and cancels nothing', async () => {
    renderTray()
    await openDialog()
    h.apiPost.mockResolvedValueOnce({ matched: 0, cancelled: 0, dryRun: true, sample: [] })
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Check what matches' }))
    expect(await within(dialog()).findByText('No draft in 2083 is 30 days old or more. Nothing would be cancelled.')).toBeTruthy()
    expect(within(dialog()).queryByRole('checkbox')).toBeNull()
    expect(within(dialog()).queryByRole('button', { name: /^Cancel \d+ draft/ })).toBeNull()
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(h.apiPost).toHaveBeenCalledTimes(1)
  })

  it('a dry run refused for not being finance staff says so, with no retry', async () => {
    renderTray()
    await openDialog()
    h.apiPost.mockRejectedValueOnce(envelope(403, 'FINANCE_STAFF_REQUIRED'))
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Check what matches' }))
    expect(await within(dialog()).findByText(/Only finance staff at this school/)).toBeTruthy()
    expect(within(dialog()).queryByRole('button', { name: 'Try again' })).toBeNull()
    expect((within(dialog()).getByRole('button', { name: 'Cancel drafts' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('a dry run that fails for another reason can be tried again', async () => {
    renderTray()
    await openDialog()
    h.apiPost.mockRejectedValueOnce({ message: 'Network Error' }).mockResolvedValueOnce({ matched: 2, cancelled: 0, dryRun: true, sample: ['INV-1', 'INV-2'] })
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Check what matches' }))
    fireEvent.click(await within(dialog()).findByRole('button', { name: 'Try again' }))
    expect(await within(dialog()).findByText('2 drafts are cancelled')).toBeTruthy()
    expect(h.apiPost).toHaveBeenCalledTimes(2)
  })

  async function toConfirmed() {
    renderTray()
    await openDialog()
    h.apiPost.mockResolvedValueOnce({ matched: 3, cancelled: 0, dryRun: true, sample: ['INV-1', 'INV-2', 'INV-3'] })
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Check what matches' }))
    fireEvent.click(await within(dialog()).findByRole('checkbox'))
  }

  it('a cancel refused without billing permission says so in place', async () => {
    await toConfirmed()
    h.apiPost.mockRejectedValueOnce(envelope(403))
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Cancel 3 drafts' }))
    expect(await within(dialog()).findByRole('alert')).toHaveProperty('textContent', "You don't have permission to cancel drafts at this school.")
  })

  it('a cancel that fails part way says some may be cancelled', async () => {
    await toConfirmed()
    h.apiPost.mockRejectedValueOnce({ response: { status: 504, data: { message: 'Endpoint request timed out' } } })
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Cancel 3 drafts' }))
    expect(await within(dialog()).findByText(/Some drafts may already be cancelled/)).toBeTruthy()
  })
})
