import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@edforge/api-client', () => ({
  apiGet: vi.fn(() => Promise.resolve({})),
  apiPost: vi.fn(() => Promise.resolve({})),
}))

import { apiGet, apiPost } from '@edforge/api-client'
import {
  closeDrawer,
  copyFeeYear,
  endAgreement,
  getAccountFamilies,
  getAgreementsSummary,
  getDrawerCloses,
  getFeeCleanup,
  getFeeDuplicates,
  getInvoicesForecast,
  getInvoicesUnbilled,
  previewAgreement,
} from '../services/finance-views.service'

const get = vi.mocked(apiGet)
const post = vi.mocked(apiPost)
const S = '/finance/schools/sch-1'

describe('edforge#1768 routes ride existing paths', () => {
  beforeEach(() => vi.clearAllMocks())

  it('reads', async () => {
    await getAccountFamilies('sch-1', { limit: 50, cursor: 'c' })
    expect(get).toHaveBeenLastCalledWith(`${S}/student-accounts`, { limit: 50, cursor: 'c', view: 'families' })
    await getFeeDuplicates('sch-1', { academicYearId: 'y1' })
    expect(get).toHaveBeenLastCalledWith(`${S}/fee-structures/usage`, { academicYearId: 'y1', view: 'duplicates' })
    await getFeeCleanup('sch-1', { academicYear: '2083' })
    expect(get).toHaveBeenLastCalledWith(`${S}/fee-structures/usage`, { academicYear: '2083', view: 'cleanup' })
    await getInvoicesUnbilled('sch-1', { period: '2083-08' })
    expect(get).toHaveBeenLastCalledWith(`${S}/invoices/totals`, { by: 'unbilled', period: '2083-08' })
    await getInvoicesForecast('sch-1', { from: '2026-12-01', to: '2026-12-31' })
    expect(get).toHaveBeenLastCalledWith(`${S}/invoices/totals`, { by: 'forecast', from: '2026-12-01', to: '2026-12-31' })
    await getAgreementsSummary('sch-1')
    expect(get).toHaveBeenLastCalledWith(`${S}/agreements`, { view: 'summary' })
    await getDrawerCloses('sch-1', '2026-12-14')
    expect(get).toHaveBeenLastCalledWith(`${S}/payments/summary`, { view: 'drawer', day: '2026-12-14' })
  })

  it('actions', async () => {
    await closeDrawer('sch-1', { day: '2026-12-14', countedCash: 1200 })
    expect(post).toHaveBeenLastCalledWith(`${S}/payments?action=drawer-close`, { day: '2026-12-14', countedCash: 1200 })
    await copyFeeYear('sch-1', { fromAcademicYearId: 'a', toAcademicYearId: 'b' })
    expect(post).toHaveBeenLastCalledWith(`${S}/fee-structures?action=copy-year`, { fromAcademicYearId: 'a', toAcademicYearId: 'b' })
    await previewAgreement('sch-1', { x: 1 })
    expect(post).toHaveBeenLastCalledWith(`${S}/agreements?preview=true`, { x: 1 })
    const body = { version: 2, mode: 'end', endMode: 'termEnd', reason: 'left school' } as const
    await endAgreement('sch-1', 'ag1', body)
    expect(post).toHaveBeenLastCalledWith(`${S}/agreements/ag1/cancel`, body)
  })
})
