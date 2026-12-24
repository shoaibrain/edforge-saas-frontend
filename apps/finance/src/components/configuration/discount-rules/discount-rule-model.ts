/**
 * Discount rules as invoice generation reads them (finance
 * `applySiblingRuleDiscounts`): three kinds exist — sibling, scholarship and
 * staff_child; a sibling rule fits a child when the family's active children,
 * the child billed included, number at least `minSiblings`; a named rule fits
 * the students its condition lists; a rule applies to the invoices of its own
 * academic year; per fee line, of the rules that fit, the highest `priority`
 * wins (an equal priority falls to an order the school can't see), and rules
 * never add up. A percentage is of the fee after any part-year reduction and
 * `maxDiscountAmount` caps it per fee line.
 */
import type { CreateDiscountRuleDto, DiscountRule, FeeType, UpdateDiscountRuleDto } from '@edforge/types'
import type { AcademicYearOption } from '@edforge/finance-services'
import { readApiError } from '@edforge/api-client/errors'
import { extractValidationErrors } from '../../../lib/api-validation-errors'
import { financeErrorMessage } from '../../../lib/finance-error-messages'
import { parseAmountInput } from '../../../utils/amount'

export type RuleKind = 'sibling' | 'scholarship' | 'staff_child'
export const MAX_NAMED_STUDENTS = 500
export const SUPPORTED_KINDS: readonly RuleKind[] = ['sibling', 'scholarship', 'staff_child']
export const SIBLING_CHOICES = [2, 3, 4, 5] as const
const PRIORITY_MAX = 999
const DEFAULT_MIN_SIBLINGS = 2

/** The children a sibling rule needs, or null for a kind invoices never apply. */
export function siblingsOf(rule: Pick<DiscountRule, 'condition'>): number | null {
  return rule.condition.type === 'sibling' ? (rule.condition.minSiblings ?? DEFAULT_MIN_SIBLINGS) : null
}

/** What kind of condition a rule carries. */
export function kindOf(rule: Pick<DiscountRule, 'condition'>): RuleKind {
  const type = rule.condition.type
  return type === 'scholarship' || type === 'staff_child' ? type : 'sibling'
}

/** The students a named rule applies to (a sibling rule names none). */
export function studentsOf(rule: Pick<DiscountRule, 'condition'>): string[] {
  const c = rule.condition
  // A stored scholarship or staff-child rule can come back with no list at all.
  return c.type === 'scholarship' || c.type === 'staff_child' ? [...(c.studentIds ?? [])] : []
}

export interface RuleYearGroup {
  yearId: string
  year?: AcademicYearOption
  rules: DiscountRule[]
}

/** Rules by academic year: the current year first, then the latest; a year the school no longer lists comes last. Within a year, the winning priority first. */
export function yearGroups(rules: readonly DiscountRule[], years: readonly AcademicYearOption[]): RuleYearGroup[] {
  const byYear = new Map<string, DiscountRule[]>()
  for (const rule of rules) byYear.set(rule.academicYearId, [...(byYear.get(rule.academicYearId) ?? []), rule])
  const known = [...years].sort((a, b) => Number(b.isCurrent) - Number(a.isCurrent) || b.startDate.localeCompare(a.startDate))
  const order = [...known.map((y) => y.yearId).filter((id) => byYear.has(id)), ...[...byYear.keys()].filter((id) => !known.some((y) => y.yearId === id))]
  return order.map((yearId) => ({
    yearId,
    year: known.find((y) => y.yearId === yearId),
    rules: (byYear.get(yearId) ?? []).sort((a, b) => b.priority - a.priority || a.name.localeCompare(b.name)),
  }))
}

/** What decides between rules: the year, the priority, the children needed and the fees. */
export interface RuleShape {
  id?: string
  academicYearId: string
  priority: number
  minSiblings: number | null
  feeTypes: readonly FeeType[]
}

export function shapeOf(rule: DiscountRule): RuleShape {
  return { id: rule.id, academicYearId: rule.academicYearId, priority: rule.priority, minSiblings: siblingsOf(rule), feeTypes: rule.applicableFeeTypes }
}

/**
 * `used`: this rule wins where both fit. `sometimes`: the other wins for
 * families of `from` or more children. `never`: the other fits every family
 * this one fits and wins, so this one is never used on those fees. `tie`:
 * the same priority, so which one is used is not set.
 */
export type OverlapOutcome = 'used' | 'sometimes' | 'never' | 'tie'

export interface Overlap {
  rule: DiscountRule
  feeTypes: FeeType[]
  outcome: OverlapOutcome
  from: number
}

/** The other sibling rules of the same year on any of the same fees, and which one a family gets. */
export function overlapsOf(subject: RuleShape, rules: readonly DiscountRule[]): Overlap[] {
  if (subject.minSiblings === null) return []
  const mine = subject.minSiblings
  return rules.flatMap((rule): Overlap[] => {
    const theirs = siblingsOf(rule)
    if (rule.id === subject.id || theirs === null || rule.academicYearId !== subject.academicYearId) return []
    const feeTypes = subject.feeTypes.filter((ft) => rule.applicableFeeTypes.includes(ft))
    if (feeTypes.length === 0) return []
    const from = Math.max(mine, theirs)
    const outcome: OverlapOutcome =
      subject.priority > rule.priority ? 'used' : subject.priority === rule.priority ? 'tie' : theirs <= mine ? 'never' : 'sometimes'
    return [{ rule, feeTypes, outcome, from }]
  })
}

/** True when another rule wins on every fee this one covers, for every family it fits. */
export function neverUsed(subject: RuleShape, rules: readonly DiscountRule[]): boolean {
  if (subject.minSiblings === null || subject.feeTypes.length === 0) return false
  const lost = new Set(
    overlapsOf(subject, rules)
      .filter((o) => o.outcome === 'never')
      .flatMap((o) => o.feeTypes),
  )
  return subject.feeTypes.every((ft) => lost.has(ft))
}

export interface RuleDraft {
  kind: RuleKind
  name: string
  description: string
  minSiblings: number
  studentIds: string[]
  scholarshipLabel: string
  type: 'percentage' | 'fixed'
  valueText: string
  capText: string
  feeTypes: FeeType[]
  academicYearId: string
  priorityText: string
}

export type RuleField = 'name' | 'students' | 'value' | 'cap' | 'feeTypes' | 'priority' | 'year'

export function emptyDraft(academicYearId: string): RuleDraft {
  return {
    kind: 'sibling',
    name: '',
    description: '',
    minSiblings: DEFAULT_MIN_SIBLINGS,
    studentIds: [],
    scholarshipLabel: '',
    type: 'percentage',
    valueText: '',
    capText: '',
    feeTypes: [],
    academicYearId,
    priorityText: '0',
  }
}

export function draftOf(rule: DiscountRule): RuleDraft {
  const c = rule.condition
  return {
    kind: kindOf(rule),
    name: rule.name,
    description: rule.description ?? '',
    minSiblings: siblingsOf(rule) ?? DEFAULT_MIN_SIBLINGS,
    studentIds: studentsOf(rule),
    scholarshipLabel: c.type === 'scholarship' ? (c.scholarshipId ?? '') : '',
    type: rule.type,
    valueText: String(rule.value),
    capText: rule.maxDiscountAmount ? String(rule.maxDiscountAmount) : '',
    feeTypes: [...rule.applicableFeeTypes],
    academicYearId: rule.academicYearId,
    priorityText: String(rule.priority),
  }
}

function priorityOf(text: string): number | null {
  const s = text.trim()
  if (s === '') return 0
  if (!/^\d+$/.test(s)) return null
  const n = Number(s)
  return n <= PRIORITY_MAX ? n : null
}

/** The cap only a percentage carries; a fixed amount is its own limit. */
function capOf(d: RuleDraft): number | undefined {
  return d.type === 'percentage' && d.capText.trim() ? parseAmountInput(d.capText) : undefined
}

/** The fields that cannot be saved as they are: what the server would refuse, and a discount of nothing. */
export function validate(d: RuleDraft): RuleField[] {
  const value = parseAmountInput(d.valueText)
  const cap = capOf(d)
  const named = d.kind !== 'sibling'
  return [
    (!d.name.trim() || d.name.trim().length > MAX_NAME_LENGTH) && 'name',
    named && (d.studentIds.length === 0 || d.studentIds.length > MAX_NAMED_STUDENTS) && 'students',
    (value <= 0 || (d.type === 'percentage' && value > 100)) && 'value',
    cap !== undefined && cap <= 0 && 'cap',
    d.feeTypes.length === 0 && 'feeTypes',
    priorityOf(d.priorityText) === null && 'priority',
    !d.academicYearId && 'year',
  ].filter((f): f is RuleField => !!f)
}

/** The message a refused field shows: a value reads as a percentage or an amount. */
export const MAX_NAME_LENGTH = 200

export function errorKey(field: RuleField, type: RuleDraft['type'], d?: Pick<RuleDraft, 'name'>): string {
  if (field === 'name' && d && d.name.trim().length > MAX_NAME_LENGTH) return 'nameLong'
  return field === 'value' ? (type === 'percentage' ? 'percent' : 'amount') : field
}

export function draftShape(d: RuleDraft, id?: string): RuleShape {
  return {
    id,
    academicYearId: d.academicYearId,
    priority: priorityOf(d.priorityText) ?? 0,
    minSiblings: d.kind === 'sibling' ? d.minSiblings : null,
    feeTypes: d.feeTypes,
  }
}

function conditionOf(d: RuleDraft): CreateDiscountRuleDto['condition'] {
  if (d.kind === 'sibling') return { type: 'sibling', minSiblings: d.minSiblings }
  const studentIds = [...d.studentIds]
  if (d.kind === 'staff_child') return { type: 'staff_child', studentIds }
  const scholarshipId = d.scholarshipLabel.trim()
  return { type: 'scholarship', studentIds, ...(scholarshipId && { scholarshipId }) }
}

export function toCreate(d: RuleDraft): CreateDiscountRuleDto {
  const description = d.description.trim()
  const cap = capOf(d)
  return {
    name: d.name.trim(),
    ...(description && { description }),
    academicYearId: d.academicYearId,
    type: d.type,
    value: parseAmountInput(d.valueText),
    applicableFeeTypes: [...d.feeTypes],
    condition: conditionOf(d),
    priority: priorityOf(d.priorityText) ?? 0,
    ...(cap !== undefined && { maxDiscountAmount: cap }),
  }
}

function sameStudents(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false
  const set = new Set(a)
  return b.every((id) => set.has(id))
}

/** Only what changed. Type and value travel together, so the server checks a percentage against 100; a cleared cap is sent as null. */
export function toUpdate(d: RuleDraft, rule: DiscountRule): UpdateDiscountRuleDto {
  const next = toCreate(d)
  const patch: UpdateDiscountRuleDto = {}
  if (next.name !== rule.name) patch.name = next.name
  if (d.description.trim() !== (rule.description ?? '')) patch.description = d.description.trim()
  if (next.type !== rule.type || next.value !== rule.value) {
    patch.type = next.type
    patch.value = next.value
  }
  const sameFees =
    next.applicableFeeTypes.length === rule.applicableFeeTypes.length && next.applicableFeeTypes.every((ft) => rule.applicableFeeTypes.includes(ft))
  if (!sameFees) patch.applicableFeeTypes = next.applicableFeeTypes
  const current = rule.condition
  const conditionChanged =
    current.type !== d.kind ||
    !sameStudents(studentsOf(rule), d.studentIds) ||
    (d.kind === 'scholarship' && d.scholarshipLabel.trim() !== (current.type === 'scholarship' ? (current.scholarshipId ?? '') : '')) ||
    (d.kind === 'sibling' && siblingsOf(rule) !== d.minSiblings)
  if (conditionChanged) patch.condition = next.condition
  if (next.priority !== rule.priority) patch.priority = next.priority
  const cap = next.maxDiscountAmount ?? null
  if (cap !== (rule.maxDiscountAmount ?? null)) patch.maxDiscountAmount = cap
  return patch
}

const SERVER_FIELDS: Record<string, RuleField> = {
  name: 'name',
  value: 'value',
  maxDiscountAmount: 'cap',
  applicableFeeTypes: 'feeTypes',
  priority: 'priority',
  academicYearId: 'year',
}

function serverField(path: string): RuleField | undefined {
  if (path === 'condition.studentIds' || path.startsWith('condition.studentIds.') || path === 'condition') return 'students'
  return SERVER_FIELDS[path.split('.')[0] ?? '']
}

/** A validation refusal split into the form's fields and the messages that name no field. */
export function serverValidation(err: unknown): { fields: RuleField[]; other: string[] } {
  const fields = new Set<RuleField>()
  const other: string[] = []
  for (const e of extractValidationErrors(err)) {
    const field = serverField(e.path)
    if (field) fields.add(field)
    else other.push(e.message)
  }
  return { fields: [...fields], other }
}

/** Plain words for a refusal to save or delete a rule; null leaves the caller's fallback. */
export function discountRuleRefusal(err: unknown, t: (key: string) => string): string | null {
  const known = financeErrorMessage(err, t)
  if (known) return known
  const { status, code } = readApiError(err)
  if (code === 'FINANCE_STAFF_REQUIRED') return t('discountRules.refused.staff')
  if (status === 403) return t('discountRules.refused.permission')
  if (status === 404) return t('discountRules.refused.notFound')
  if (status === 409) return t('discountRules.refused.conflict')
  if (status === 400 && extractValidationErrors(err).length > 0) return t('discountRules.refused.invalid')
  return null
}
