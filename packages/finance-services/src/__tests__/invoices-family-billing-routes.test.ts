import { describe, it, expect, vi, beforeEach } from 'vitest'

/**
 * Route-shape guard for the family-billing additions to invoices.service:
 * provenance read + generate-invoice agreement-override body. Pins the exact
 * URLs + bodies so a refactor can't silently invent a wrong path (the
 * PR#93-class 403-SigV4 failure).
 */

vi.mock('@edforge/api-client', () => ({
  api: { get: vi.fn(() => Promise.resolve({ data: {} })) },
  apiGet: vi.fn(() => Promise.resolve({})),
  apiPost: vi.fn(() => Promise.resolve({})),
  apiPatch: vi.fn(() => Promise.resolve({})),
  apiPostWithStatus: vi.fn(() => Promise.resolve({ status: 200, data: {} })),
}))

import { apiGet, apiPost } from '@edforge/api-client'
import {
  getInvoiceProvenance,
  generateInvoice,
  issueInvoice,
} from '../services/invoices.service'

const mockApiGet = vi.mocked(apiGet)
const mockApiPost = vi.mocked(apiPost)

const SCHOOL = 'sch-1'
const INVOICE = 'inv-1'

const GENERATE_BODY = {
  studentId: 'stu-1',
  academicYear: '2083',
  feeStructureIds: ['fee-1'],
  dueDate: '2026-05-01',
}

const KEYED = { headers: { 'Idempotency-Key': expect.stringMatching(/^[0-9a-f-]{36}$/) } }

describe('invoices.service family-billing route shapes', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('getInvoiceProvenance → GET .../invoices/:invoiceId/provenance', async () => {
    await getInvoiceProvenance(SCHOOL, INVOICE)
    expect(mockApiGet).toHaveBeenCalledWith(
      `/finance/schools/${SCHOOL}/invoices/${INVOICE}/provenance`,
    )
  })

  it('generateInvoice (no opts) → POST .../invoices with the plain body', async () => {
    await generateInvoice(SCHOOL, GENERATE_BODY)
    expect(mockApiPost).toHaveBeenCalledWith(
      `/finance/schools/${SCHOOL}/invoices`,
      GENERATE_BODY,
      KEYED,
    )
  })

  it('generateInvoice (overrideAgreement) → POST .../invoices with overrideAgreement:true on the SAME route', async () => {
    await generateInvoice(SCHOOL, GENERATE_BODY, { overrideAgreement: true })
    expect(mockApiPost).toHaveBeenCalledWith(
      `/finance/schools/${SCHOOL}/invoices`,
      { ...GENERATE_BODY, overrideAgreement: true },
      KEYED,
    )
  })

  it('generateInvoice (overrideAgreement + reason) → sends the trimmed overrideReason (FIN-AG.6)', async () => {
    await generateInvoice(SCHOOL, GENERATE_BODY, { overrideAgreement: true, overrideReason: '  Parent asked for catalog billing  ' })
    expect(mockApiPost).toHaveBeenCalledWith(
      `/finance/schools/${SCHOOL}/invoices`,
      { ...GENERATE_BODY, overrideAgreement: true, overrideReason: 'Parent asked for catalog billing' },
      KEYED,
    )
  })

  it('issueInvoice (override) → POST .../issue with { overrideAgreement, overrideReason } (FIN-AG.7)', async () => {
    await issueInvoice(SCHOOL, 'inv-1', { overrideAgreement: true, overrideReason: 'Agreed with the family' })
    expect(mockApiPost).toHaveBeenCalledWith(
      `/finance/schools/${SCHOOL}/invoices/inv-1/issue`,
      { overrideAgreement: true, overrideReason: 'Agreed with the family' },
    )
  })

  it('generateInvoice (overrideAgreement:false) → does NOT add the flag', async () => {
    await generateInvoice(SCHOOL, GENERATE_BODY, { overrideAgreement: false })
    expect(mockApiPost).toHaveBeenCalledWith(
      `/finance/schools/${SCHOOL}/invoices`,
      GENERATE_BODY,
      KEYED,
    )
  })

  it('generateInvoice sends the caller\'s Idempotency-Key unchanged', async () => {
    await generateInvoice(SCHOOL, GENERATE_BODY, { idempotencyKey: '11111111-1111-4111-8111-111111111111' })
    expect(mockApiPost).toHaveBeenCalledWith(
      `/finance/schools/${SCHOOL}/invoices`,
      GENERATE_BODY,
      { headers: { 'Idempotency-Key': '11111111-1111-4111-8111-111111111111' } },
    )
  })
})
