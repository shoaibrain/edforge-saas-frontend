/** What a grade is billed, and what can be done with each fee. */
import { appliesToGrade, perBill, type CatalogEntry } from '../../../lib/finance'
import { roundMoney } from '../../../utils/amount'

/** What every student pays first, then what some do, then what is paid once on joining. */
const TYPE_ORDER = ['tuition', 'hostel', 'transport', 'miscellaneous', 'admission']
const rank = (type: string) => (TYPE_ORDER.indexOf(type) + 1 || TYPE_ORDER.length + 1)

/** Every fee the grade is billed today. A test-looking one still bills, so it shows and can be removed. */
export const feesOfGrade = (entries: readonly CatalogEntry[], grade: string) =>
  entries.filter((e) => e.fee.isActive && appliesToGrade(e.fee, grade)).sort((a, b) => rank(a.fee.feeType) - rank(b.fee.feeType) || a.fee.name.localeCompare(b.fee.name))

/** Who is billed it, in the school's words for the groups that have one. */
export function whoPays({ fee }: CatalogEntry): string {
  if (fee.autoApplyOnEnrollment || fee.enrollmentTypes?.includes('new_admission')) return 'new'
  if (fee.assignmentMode !== 'opt_in') return 'everyone'
  return fee.feeType === 'hostel' ? 'boarders' : fee.feeType === 'transport' ? 'riders' : 'optIn'
}

/** What every student of the grade is billed each month: an opt-in or new-students-only tuition is only some of theirs. */
export const monthlyTuition = (entries: readonly CatalogEntry[], grade: string) =>
  roundMoney(feesOfGrade(entries, grade).reduce((n, e) => (e.standing !== 'test' && e.fee.feeType === 'tuition' && e.fee.frequency === 'monthly' && e.fee.assignmentMode !== 'opt_in' && !e.fee.enrollmentTypes?.length ? n + perBill(e.fee) : n), 0))

/** Delete only a fee the server says was never on an invoice, draft or not; any doubt, stop it. */
export const canDelete = ({ usage, standing }: CatalogEntry) =>
  !!usage && usage.invoices === 0 && usage.billed === 0 && usage.drafts === 0 && (standing === 'never_billed' || standing === 'test')

/** Stopped fees that can come back: a copy still in use has taken a stopped one's place. */
export function stoppedFees(entries: readonly CatalogEntry[]): CatalogEntry[] {
  const inUse = new Set(entries.filter((e) => e.fee.isActive).map((e) => e.key.slice(e.key.indexOf('|'))))
  return entries.filter((e) => e.standing === 'retired' && !inUse.has(e.key.slice(e.key.indexOf('|'))))
}

/** A fee's grades as the school reads them: every grade, "Grade 1 – Grade 5", or a list. */
export function gradeSpan(fee: { gradeLevels?: string[] }, grades: readonly string[], label: (g: string) => string, allLabel: string): string {
  const own = fee.gradeLevels ?? []
  if (own.length === 0 || grades.every((g) => own.includes(g))) return allLabel
  const idx = own.map((g) => grades.indexOf(g)).filter((i) => i >= 0).sort((a, b) => a - b)
  const run = idx.length > 1 && idx.every((v, i) => i === 0 || v === idx[i - 1]! + 1)
  if (run) return `${label(grades[idx[0]!]!)} – ${label(grades[idx[idx.length - 1]!]!)}`
  return own.map(label).join(', ')
}
