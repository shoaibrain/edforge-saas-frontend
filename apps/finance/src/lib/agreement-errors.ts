/**
 * Readers for the family-billing 409s. Each reads the backend wire envelope
 * (see api-validation-errors.ts) and returns a typed view the UI can act on.
 */

import type {
  AgreementDateRefusalCode,
  AgreementDateWarning as SharedAgreementDateWarning,
} from '@aibrains/shared-types'
import { extractApiErrorBody, extractApiErrorCode } from './api-validation-errors'

/**
 * FB-3.10 — 409 `AGREEMENT_ACTIVE` body from the single-generate path. Emitted
 * ONLY by POST /finance/schools/:s/invoices when an active agreement covers the
 * student for the requested fee types. Bulk-generate records per-student
 * failures in its job result instead, so the override dialog attaches to the
 * single modal only.
 */
export interface AgreementActiveError {
  code: 'AGREEMENT_ACTIVE'
  message?: string
  agreementId: string
  // Optional: the read-time guard includes it; the lock-backstop
  // (concurrent-generate) 409 omits it. Gate the dialog on agreementId only.
  existingInvoiceId?: string
  coveredFeeTypes?: string[]
}

export function parseAgreementActive(err: unknown): AgreementActiveError | null {
  const resp = (err as { response?: { status?: number } } | undefined)?.response
  if (resp?.status !== 409) return null
  const data = extractApiErrorBody(err) as Partial<AgreementActiveError> | null
  if (data?.code !== 'AGREEMENT_ACTIVE' || !data.agreementId) return null
  return {
    code: 'AGREEMENT_ACTIVE',
    message: data.message,
    agreementId: data.agreementId,
    existingInvoiceId: data.existingInvoiceId,
    coveredFeeTypes: data.coveredFeeTypes ?? [],
  }
}

/** FIN-AG.7 — 409 `AGREEMENT_COVERS_DRAFT` on issuing a draft an active agreement now covers. */
export interface AgreementCoversDraftError {
  agreementId?: string
  invoiceId?: string
}

export function parseAgreementCoversDraft(err: unknown): AgreementCoversDraftError | null {
  if (extractApiErrorCode(err) !== 'AGREEMENT_COVERS_DRAFT') return null
  const body = extractApiErrorBody(err)
  return {
    agreementId: typeof body?.agreementId === 'string' ? body.agreementId : undefined,
    invoiceId: typeof body?.invoiceId === 'string' ? body.invoiceId : undefined,
  }
}

/** FIN-AG.8 — the agreement invoice a 409 `FEE_PRICED_BY_AGREEMENT` names, when it names one. */
export function feePricedByAgreementInvoice(err: unknown): { invoiceId: string; invoiceNumber?: string } | null {
  if (extractApiErrorCode(err) !== 'FEE_PRICED_BY_AGREEMENT') return null
  const body = extractApiErrorBody(err)
  if (typeof body?.invoiceId !== 'string') return null
  return {
    invoiceId: body.invoiceId,
    invoiceNumber: typeof body.invoiceNumber === 'string' ? body.invoiceNumber : undefined,
  }
}

export type ConflictKind = 'openInvoices' | 'overlap' | 'dateWarning' | null

/** Classify an activate 409 by its domain code. */
export function conflictKindFromError(err: unknown): ConflictKind {
  const code = extractApiErrorCode(err)
  if (code === 'CONFLICTING_OPEN_INVOICES') return 'openInvoices'
  if (code === 'AGREEMENT_OVERLAP') return 'overlap'
  if (code === AGREEMENT_DATE_WARNING) return 'dateWarning'
  return null
}

/**
 * FIN-AG.1 — 409 on create, PATCH and activate when a date is more than 2
 * years from the school's today. Resubmitting the same body with
 * `acknowledgeDateWarning: true` proceeds.
 */
export const AGREEMENT_DATE_WARNING = 'AGREEMENT_DATE_WARNING'

/** One far-from-today date off the AGREEMENT_DATE_WARNING body. */
export type AgreementDateWarning = Pick<SharedAgreementDateWarning, 'field' | 'date'>

export function agreementDateWarningsFromError(err: unknown): AgreementDateWarning[] {
  const warnings = extractApiErrorBody(err)?.warnings
  if (!Array.isArray(warnings)) return []
  return warnings
    .filter((w): w is Record<string, unknown> => !!w && typeof w === 'object')
    .filter((w) => (w.field === 'effectiveFrom' || w.field === 'effectiveTo') && typeof w.date === 'string')
    .map((w) => ({ field: w.field as AgreementDateWarning['field'], date: w.date as string }))
}

/** The backend's AG-D8 date refusals (400), as payments i18n keys. */
export const AGREEMENT_DATE_REFUSAL_KEYS: Record<AgreementDateRefusalCode, string> = {
  AGREEMENT_DATE_OUT_OF_RANGE: 'agreement.wizard.validation.dateOutOfRange',
  AGREEMENT_DATE_ORDER: 'agreement.wizard.validation.dateOrder',
  AGREEMENT_TERM_TOO_LONG: 'agreement.wizard.validation.termTooLong',
  AGREEMENT_ALREADY_ENDED: 'agreement.wizard.validation.alreadyEnded',
}

export interface AgreementDateRefusal {
  /** payments i18n key for the refusal. */
  key: string
  field: 'effectiveFrom' | 'effectiveTo'
}

/**
 * A 400 date refusal, with the field it names: `field` on a service-thrown
 * refusal, `errors[0].path[0]` on a validation-pipe one. Null for any other error.
 */
export function agreementDateRefusalFromError(err: unknown): AgreementDateRefusal | null {
  const key = (AGREEMENT_DATE_REFUSAL_KEYS as Record<string, string | undefined>)[extractApiErrorCode(err) ?? '']
  if (!key) return null
  const body = extractApiErrorBody(err)
  const firstPath = Array.isArray(body?.errors)
    ? (body.errors[0] as { path?: unknown } | undefined)?.path
    : undefined
  const named = body?.field ?? (Array.isArray(firstPath) ? firstPath[0] : undefined)
  return { key, field: named === 'effectiveFrom' ? 'effectiveFrom' : 'effectiveTo' }
}

/** One conflicting open invoice off the 409 CONFLICTING_OPEN_INVOICES body. */
export interface OpenInvoiceConflict {
  invoiceId: string
  invoiceNumber: string
  grandTotal: number
  matchedFeeTypes: string[]
  /** FIN-AG.7 — a standard draft (not yet issued) the agreement would conflict with. */
  isDraft?: boolean
}

export function openInvoiceConflictsFromError(err: unknown): OpenInvoiceConflict[] {
  // Backend throws ConflictException({ code, message, conflicts }) — the
  // count is the length of `conflicts`; each entry identifies the invoice.
  const conflicts = extractApiErrorBody(err)?.conflicts
  if (!Array.isArray(conflicts)) return []
  return conflicts
    .filter(
      (c): c is Record<string, unknown> => !!c && typeof c === 'object',
    )
    .map((c) => ({
      invoiceId: typeof c.invoiceId === 'string' ? c.invoiceId : '',
      invoiceNumber: typeof c.invoiceNumber === 'string' ? c.invoiceNumber : '',
      grandTotal: typeof c.grandTotal === 'number' ? c.grandTotal : 0,
      matchedFeeTypes: Array.isArray(c.matchedFeeTypes)
        ? c.matchedFeeTypes.map(String)
        : [],
      ...(c.isDraft === true ? { isDraft: true } : {}),
    }))
}
