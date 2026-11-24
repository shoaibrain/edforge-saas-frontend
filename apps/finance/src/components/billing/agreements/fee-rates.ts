/**
 * What a covered fee type would cost at the school's standard rate, for the
 * grades of the students on the agreement, read from the fee structures, and
 * whether an agreement may cover it at all (the server refuses taxed fees).
 */
import type { FeeStructure, FeeType } from '@edforge/types'

export interface StandardRate {
  /** Distinct amounts of the matching active structures, lowest first. */
  amounts: number[]
  /** The matching structures' frequency when they share one. */
  frequency?: string
  /** A matching structure carries tax: the agreement cannot cover this fee type. */
  taxed: boolean
}

function appliesTo(fee: FeeStructure, grades: readonly string[]): boolean {
  if (!fee.gradeLevels?.length || grades.length === 0) return true
  return grades.some((g) => fee.gradeLevels.includes(g))
}

export function standardRate(
  structures: readonly FeeStructure[],
  feeType: FeeType,
  grades: readonly string[],
): StandardRate {
  const active = structures.filter((fee) => fee.isActive !== false && fee.feeType === feeType)
  const matching = active.filter((fee) => appliesTo(fee, grades))
  const amounts = [...new Set(matching.map((fee) => fee.amount))].sort((a, b) => a - b)
  const frequencies = [...new Set(matching.map((fee) => fee.frequency))]
  return {
    amounts,
    ...(frequencies.length === 1 && { frequency: frequencies[0] }),
    // The server refuses a fee type any active structure taxes, whatever its grades.
    taxed: active.some((fee) => (fee.taxRate ?? 0) > 0),
  }
}

/** A date typed with a Bikram Sambat year into an AD field reads as AD 2070 or later. */
export function looksLikeBsYear(iso: string): boolean {
  const year = Number(iso.slice(0, 4))
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) && year >= 2070 && year <= 2100
}

/** Split `total` into `count` shares to the paisa; the remainder goes to the first shares. */
export function splitEvenly(total: number, count: number): number[] {
  if (count <= 0 || !(total > 0)) return []
  const paisa = Math.round(total * 100)
  const base = Math.floor(paisa / count)
  const rest = paisa - base * count
  return Array.from({ length: count }, (_, i) => (base + (i < rest ? 1 : 0)) / 100)
}
