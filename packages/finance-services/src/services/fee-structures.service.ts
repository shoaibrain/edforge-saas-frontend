/**
 * Fee Structures Service
 *
 * API client for school fee structure CRUD operations.
 * Admin-only: configures what fees a school charges.
 */

import { apiGet, apiPost, apiPatch, apiDelete } from '@edforge/api-client'
import type {
  FeeStructure,
  CreateFeeStructureDto,
  UpdateFeeStructureDto,
} from '@edforge/types'
import type { FinanceListQueryParams, FinancePaginatedResponse } from '../types/pagination'
import { normalizeFinanceListResponse } from '../utils/normalize-finance-list-response'

/**
 * Get fee structures for a school (cursor-paginated).
 */
export async function getFeeStructures(
  schoolId: string,
  params?: FinanceListQueryParams,
): Promise<FinancePaginatedResponse<FeeStructure>> {
  const response = await apiGet<FinancePaginatedResponse<FeeStructure> | FeeStructure[]>(
    `/finance/schools/${schoolId}/fee-structures`,
    params as Record<string, unknown>,
  )
  return normalizeFinanceListResponse(response)
}

export async function getFeeStructure(
  schoolId: string,
  feeStructureId: string,
): Promise<FeeStructure> {
  return apiGet<FeeStructure>(
    `/finance/schools/${schoolId}/fee-structures/${feeStructureId}`,
  )
}

export async function createFeeStructure(
  schoolId: string,
  data: CreateFeeStructureDto,
): Promise<FeeStructure> {
  return apiPost<FeeStructure, CreateFeeStructureDto>(
    `/finance/schools/${schoolId}/fee-structures`,
    data,
  )
}

export async function updateFeeStructure(
  schoolId: string,
  feeStructureId: string,
  data: UpdateFeeStructureDto,
): Promise<FeeStructure> {
  return apiPatch<FeeStructure, UpdateFeeStructureDto>(
    `/finance/schools/${schoolId}/fee-structures/${feeStructureId}`,
    data,
  )
}

/** What one fee family billed in a year (`feeStructureUsageItemSchema`). */
export interface FeeStructureUsageItem {
  /** The version-chain root of `currentFeeStructureId`. */
  familyId: string
  /** Every id that is the same fee: its versions, copies, a deleted fee and its replacement. */
  feeStructureIds: string[]
  currentFeeStructureId: string
  /** Issued-and-later invoices with a line of the fee (not drafts, not cancelled). */
  invoices: number
  students: number
  billed: number
  /** Each invoice's `amountPaid` spread over its lines in proportion to their totals. */
  paid: number
  drafts: number
  draftTotal: number
  draftsAtOldVersion: number
  /** Active agreements today covering the fee's type; absent when agreements could not be read. */
  agreements?: number
  /** No invoice and no draft. */
  neverBilled: boolean
}

export interface FeeStructureUsage {
  schoolId: string
  academicYear: string
  /** Every fee family of the year, unbilled ones included. */
  items: FeeStructureUsageItem[]
  /** The invoice read stopped at its budget: every figure is partial. */
  truncated: boolean
}

/** `GET /finance/schools/:schoolId/fee-structures/usage?academicYear=` — what each fee billed in the year, in one read. */
export async function getFeeStructureUsage(schoolId: string, academicYear: string): Promise<FeeStructureUsage> {
  return apiGet<FeeStructureUsage>(`/finance/schools/${schoolId}/fee-structures/usage`, { academicYear })
}

/** Every version of a fee (a price change makes a new one), newest first as the server returns them. */
export async function getFeeStructureVersions(schoolId: string, feeStructureId: string): Promise<FeeStructure[]> {
  const res = await apiGet<{ items: FeeStructure[] }>(`/finance/schools/${schoolId}/fee-structures/${feeStructureId}/versions`)
  return res?.items ?? []
}

export async function deleteFeeStructure(
  schoolId: string,
  feeStructureId: string,
): Promise<void> {
  return apiDelete<void>(
    `/finance/schools/${schoolId}/fee-structures/${feeStructureId}`,
  )
}

export const feeStructuresService = {
  getFeeStructures,
  getFeeStructure,
  createFeeStructure,
  updateFeeStructure,
  deleteFeeStructure,
}
