/**
 * New fee and Edit fee as rules: the draft a person fills in, what the server
 * would refuse (checked before sending), whether the same fee already exists,
 * what the family pays for the rest of the year, and the request to send.
 *
 * A price (amount or tax) is never changed here: editing a fee leaves them as
 * they are and "Change price" makes version 2 (H7). The due-date rule and a
 * termly frequency wait on the backend (edforge#1518, edforge#1515) and are
 * not offered.
 */
import { bsToGregorian } from '@aibrains/shared-types'
import type { CreateFeeStructureDto, FeeFrequency, FeeStructure, FeeType, TaxType, UpdateFeeStructureDto } from '@edforge/types'
import { catalogKey } from '../../billing/generate-invoice/catalog'
import { BILLS_A_YEAR, monthOf, nextMonth, type CalendarKind } from '../../../lib/finance'
import { roundMoney } from '../../../utils/amount'

export const FEE_TYPES: readonly FeeType[] = ['tuition', 'admission', 'exam', 'transport', 'library', 'lab', 'hostel', 'uniform', 'miscellaneous']
export const FREQUENCIES: readonly FeeFrequency[] = ['monthly', 'quarterly', 'annual', 'one_time']
const CHOSEN: ReadonlySet<FeeType> = new Set(['transport', 'hostel', 'uniform'])
const VAT_RATE = 13

export interface FeeDraft {
  name: string
  description: string
  feeType: FeeType
  amountText: string
  frequency: FeeFrequency
  taxType: TaxType
  /** Empty = every grade. */
  grades: string[]
  allGrades: boolean
  newOnly: boolean
  academicYearId: string
  effectiveFrom: string
  effectiveTo: string
  autoApply: boolean
  proRate: boolean
  /** Billed only to the students assigned to it (assignmentMode `opt_in`). */
  optIn: boolean
}

export type FeeField = 'name' | 'description' | 'amount' | 'grades' | 'academicYearId' | 'effectiveFrom' | 'effectiveTo'

/** The first day of the month after today's, in the school's calendar, as an ISO date: when the next bills start. */
export function nextBillingDay(today: string, kind: CalendarKind): string {
  const next = nextMonth(monthOf(today, kind))
  if (kind === 'bs') {
    try {
      return bsToGregorian(next.year, next.month, 1)
    } catch {
      // Outside the converter's range: fall back to the Gregorian month.
    }
  }
  const ad = nextMonth(monthOf(today, 'ad'))
  return `${ad.year}-${String(ad.month).padStart(2, '0')}-01`
}

export function emptyDraft(input: { academicYearId: string; today: string; yearEnd?: string; kind: CalendarKind }): FeeDraft {
  return {
    name: '',
    description: '',
    feeType: 'tuition',
    amountText: '',
    frequency: 'monthly',
    taxType: 'none',
    grades: [],
    allGrades: false,
    newOnly: false,
    academicYearId: input.academicYearId,
    effectiveFrom: nextBillingDay(input.today, input.kind),
    effectiveTo: input.yearEnd?.slice(0, 10) ?? '',
    autoApply: false,
    proRate: true,
    optIn: false,
  }
}

export function draftOf(fee: FeeStructure): FeeDraft {
  return {
    name: fee.name,
    description: fee.description ?? '',
    feeType: fee.feeType,
    amountText: String(fee.amount),
    frequency: fee.frequency,
    taxType: fee.taxType ?? 'none',
    grades: [...(fee.gradeLevels ?? [])],
    allGrades: !fee.gradeLevels?.length,
    newOnly: (fee.enrollmentTypes ?? []).includes('new_admission'),
    academicYearId: fee.academicYearId,
    effectiveFrom: fee.effectiveFrom.slice(0, 10),
    effectiveTo: fee.effectiveTo?.slice(0, 10) ?? '',
    autoApply: !!fee.autoApplyOnEnrollment,
    proRate: !!fee.proRateOnMidTermEntry,
    optIn: fee.assignmentMode === 'opt_in',
  }
}

function amountOf(draft: Pick<FeeDraft, 'amountText'>): number {
  const n = Number(draft.amountText.replace(/,/g, ''))
  return Number.isFinite(n) ? n : NaN
}

function taxRateOf(taxType: TaxType): number {
  return taxType === 'VAT' ? VAT_RATE : 0
}

/** A family chooses these (transport by zone, hostel, uniform): never "every child". */
export function isChosen(feeType: FeeType): boolean {
  return CHOSEN.has(feeType)
}

/** What the server would refuse, by field (updateFeeStructureSchema / createFeeStructureSchema). */
export function validate(draft: FeeDraft): Partial<Record<FeeField, string>> {
  const out: Partial<Record<FeeField, string>> = {}
  const amount = amountOf(draft)
  if (!draft.name.trim()) out.name = 'nameRequired'
  else if (draft.name.trim().length > 200) out.name = 'nameMax'
  if (draft.description.length > 1000) out.description = 'descriptionMax'
  if (!draft.amountText.trim() || !(amount > 0)) out.amount = 'amountRequired'
  else if (amount > 10_000_000) out.amount = 'amountMax'
  else if (Math.round(amount * 100) !== amount * 100) out.amount = 'amountDecimals'
  // An opt-in fee with no grade chosen can be assigned to a student of any grade.
  if (!draft.optIn && !draft.allGrades && draft.grades.length === 0) out.grades = 'gradesRequired'
  if (!draft.academicYearId) out.academicYearId = 'yearRequired'
  if (!draft.effectiveFrom) out.effectiveFrom = 'fromRequired'
  if (draft.effectiveTo && draft.effectiveFrom && draft.effectiveTo <= draft.effectiveFrom) out.effectiveTo = 'toAfterFrom'
  return out
}

function gradeLevelsOf(draft: FeeDraft): string[] {
  return draft.allGrades ? [] : [...draft.grades]
}

function asFee(draft: FeeDraft): FeeStructure {
  return {
    id: '', schoolId: '', name: draft.name, academicYear: '', academicYearId: draft.academicYearId, feeType: draft.feeType,
    amount: amountOf(draft), currency: '', taxRate: taxRateOf(draft.taxType), taxType: draft.taxType, frequency: draft.frequency,
    gradeLevels: gradeLevelsOf(draft), isActive: true, autoApplyOnEnrollment: draft.autoApply,
    enrollmentTypes: draft.newOnly ? ['new_admission'] : [], effectiveFrom: draft.effectiveFrom, createdAt: '', updatedAt: '',
    assignmentMode: draft.optIn ? 'opt_in' : 'grade',
  }
}

/** An active fee of the same year that bills exactly the same thing (Bill students' catalogKey), other than the one being edited. */
export function duplicateOf(draft: FeeDraft, fees: readonly FeeStructure[], editingId?: string): FeeStructure | undefined {
  if (!(amountOf(draft) > 0) || !draft.name.trim()) return undefined
  const key = catalogKey(asFee(draft))
  return fees.find((f) => f.isActive && f.academicYearId === draft.academicYearId && f.id !== editingId && (f.versionParentId ?? f.id) !== editingId && catalogKey(f) === key)
}

/** The months of the school year a fee bills in, as 0–11 from the year's first month. */
export function billingMonths(frequency: FeeFrequency): number[] {
  if (frequency === 'monthly') return [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
  if (frequency === 'quarterly') return [0, 3, 6, 9]
  return [0]
}

export interface FeePreview {
  perBill: number
  perYear: number
  /** Bills left in the year from the fee's start; one-off and yearly fees count once. */
  billsLeft: number
  restOfYear: number
}

/** What one child pays: per bill, a full year, and the rest of this year from `startIndex` (0–11). */
export function previewOf(draft: FeeDraft, startIndex: number): FeePreview {
  const amount = amountOf(draft)
  const perBill = roundMoney((amount > 0 ? amount : 0) * (1 + taxRateOf(draft.taxType) / 100))
  const months = billingMonths(draft.frequency)
  const billsLeft = draft.frequency === 'monthly' || draft.frequency === 'quarterly' ? months.filter((m) => m >= startIndex).length : 1
  return { perBill, perYear: roundMoney(perBill * (BILLS_A_YEAR[draft.frequency] ?? 1)), billsLeft, restOfYear: roundMoney(perBill * billsLeft) }
}

export function toCreate(draft: FeeDraft, academicYearName: string, currency: string | undefined): CreateFeeStructureDto {
  return {
    name: draft.name.trim(),
    description: draft.description.trim() || undefined,
    feeType: draft.feeType,
    amount: amountOf(draft),
    ...(currency && { currency }),
    taxType: draft.taxType,
    taxRate: taxRateOf(draft.taxType),
    frequency: draft.frequency,
    gradeLevels: gradeLevelsOf(draft),
    autoApplyOnEnrollment: draft.autoApply,
    proRateOnMidTermEntry: draft.proRate,
    effectiveFrom: draft.effectiveFrom,
    effectiveTo: draft.effectiveTo || undefined,
    academicYear: academicYearName,
    academicYearId: draft.academicYearId,
    ...(draft.newOnly && { enrollmentTypes: ['new_admission'] }),
    assignmentMode: draft.optIn ? 'opt_in' : 'grade',
  }
}

/** Only the fields that changed. Price and tax never travel here (Change price makes version 2). */
export function toUpdate(draft: FeeDraft, fee: FeeStructure): UpdateFeeStructureDto {
  const before = draftOf(fee)
  const out: UpdateFeeStructureDto = {}
  if (draft.name.trim() !== before.name) out.name = draft.name.trim()
  if (draft.description.trim() !== before.description) out.description = draft.description.trim()
  if (draft.frequency !== before.frequency) out.frequency = draft.frequency
  const grades = gradeLevelsOf(draft).sort()
  const was = before.allGrades ? [] : [...before.grades].sort()
  if (grades.join(',') !== was.join(',')) out.gradeLevels = grades
  if (draft.optIn !== before.optIn) out.assignmentMode = draft.optIn ? 'opt_in' : 'grade'
  if (draft.newOnly !== before.newOnly) out.enrollmentTypes = draft.newOnly ? ['new_admission'] : []
  if (draft.autoApply !== before.autoApply) out.autoApplyOnEnrollment = draft.autoApply
  if (draft.proRate !== before.proRate) out.proRateOnMidTermEntry = draft.proRate
  if (draft.effectiveFrom !== before.effectiveFrom) out.effectiveFrom = draft.effectiveFrom
  if (draft.effectiveTo !== before.effectiveTo && draft.effectiveTo) out.effectiveTo = draft.effectiveTo
  return out
}
