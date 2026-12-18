/**
 * Fee structures, as one view: the year's catalog (versions folded into the
 * fee, copies into one row), what a year at school costs in each grade, what
 * the fees billed, the tidy-up flags, and the rows the URL asks for, grouped
 * by type. Every count is taken from the rows, so the chips add up.
 */
import { appliesToGrade, costByGrade, feeGroupOf, gradesWithoutTuition, type CatalogEntry, type CatalogGroup, type FEE_CHIPS, type FEE_FLAGS, type FeesSearch, type GradeCost } from '../../../lib/finance'
import { roundMoney } from '../../../utils/amount'

export type FeeChip = (typeof FEE_CHIPS)[number]
export type FeeFlag = (typeof FEE_FLAGS)[number]

/** One hue per fee group, the same on the band, the list and the price sheet. */
export const GROUP_TONE: Record<CatalogGroup, string> = {
  tuition: 'bg-[rgb(var(--tint))]',
  admission: 'bg-[rgb(var(--area-academics-mark))]',
  exam: 'bg-[rgb(var(--state-warning-mark))]',
  transport: 'bg-[rgb(var(--area-finance-mark))]',
  other: 'bg-[rgb(var(--state-warning-mark))]',
}

export const GROUP_ORDER: readonly CatalogGroup[] = ['tuition', 'admission', 'exam', 'transport', 'other']

const chipHolds: Record<FeeChip, (e: CatalogEntry) => boolean> = {
  in_use: (e) => e.standing === 'in_use',
  on_enrolment: (e) => e.fee.isActive && !!e.fee.autoApplyOnEnrollment && e.standing !== 'test',
  never_billed: (e) => e.standing === 'never_billed',
  retired: (e) => e.standing === 'retired',
  all: () => true,
}

export interface FeesGroup {
  group: CatalogGroup
  rows: CatalogEntry[]
  billed: number
}

export interface FeesView {
  rows: CatalogEntry[]
  groups: FeesGroup[]
  all: CatalogEntry[]
  chips: Record<FeeChip, number>
  flags: { copies: number; copyRows: number; noTuition: string[]; test: number }
  band: {
    cost: GradeCost[]
    /** Lowest and highest year at school among grades that have tuition. */
    low: number
    high: number
    billed: number
    paid: number
    /** False when the server's usage summary is not in: billed and paid are then not figures. */
    known: boolean
    byGroup: { group: CatalogGroup; billed: number }[]
    inUse: number
    changed: number
    onEnrolment: number
  }
}

function matches(e: CatalogEntry, q: string): boolean {
  const hay = [e.fee.name, e.fee.description ?? '', e.fee.feeType].join(' ').toLowerCase()
  return q.toLowerCase().split(/\s+/).filter(Boolean).every((w) => hay.includes(w))
}

export function buildFeesView(input: { entries: readonly CatalogEntry[]; grades: readonly string[]; search: FeesSearch }): FeesView {
  const { search, grades } = input
  const all = [...input.entries].sort((a, b) => a.fee.name.localeCompare(b.fee.name))
  const live = all.filter((e) => e.fee.isActive && e.standing !== 'test')
  const noTuition = gradesWithoutTuition(all, grades)

  const flagHolds: Record<FeeFlag, (e: CatalogEntry) => boolean> = {
    copies: (e) => e.copies > 1,
    no_tuition: (e) => e.fee.isActive && e.standing !== 'test' && e.fee.feeType === 'tuition',
    test: (e) => e.standing === 'test',
    never_billed: chipHolds.never_billed,
  }

  const scoped = all.filter((e) => (!search.type || feeGroupOf(e.fee) === search.type) && (!search.grade || appliesToGrade(e.fee, search.grade)))
  const q = search.q?.trim() ?? ''
  const chip: FeeChip = search.chip ?? 'in_use'
  // A search or a flag reaches every fee, whatever the chip.
  const rows = q ? scoped.filter((e) => matches(e, q)) : search.flag ? scoped.filter(flagHolds[search.flag]) : scoped.filter(chipHolds[chip])

  const groups = GROUP_ORDER.map((group) => {
    const list = rows.filter((e) => feeGroupOf(e.fee) === group)
    return { group, rows: list, billed: roundMoney(list.reduce((n, e) => n + (e.usage?.billed ?? 0), 0)) }
  }).filter((g) => g.rows.length > 0)

  const cost = costByGrade(live.map((e) => e.fee), grades)
  const withTuition = cost.filter((c) => c.tuition > 0).map((c) => c.total)
  const counted = all.filter((e) => e.standing !== 'test')
  const byGroup = GROUP_ORDER.map((group) => ({ group, billed: roundMoney(counted.filter((e) => feeGroupOf(e.fee) === group).reduce((n, e) => n + (e.usage?.billed ?? 0), 0)) }))

  return {
    rows,
    groups,
    all,
    chips: Object.fromEntries((Object.keys(chipHolds) as FeeChip[]).map((c) => [c, all.filter((e) => (!search.type || feeGroupOf(e.fee) === search.type) && (!search.grade || appliesToGrade(e.fee, search.grade))).filter(chipHolds[c]).length])) as Record<FeeChip, number>,
    flags: {
      copies: all.reduce((n, e) => n + Math.max(0, e.copies - 1), 0),
      copyRows: all.filter((e) => e.copies > 1).length,
      noTuition,
      test: all.filter(flagHolds.test).length,
    },
    band: {
      cost,
      low: withTuition.length ? Math.min(...withTuition) : 0,
      high: withTuition.length ? Math.max(...withTuition) : 0,
      billed: roundMoney(byGroup.reduce((n, g) => n + g.billed, 0)),
      paid: roundMoney(counted.reduce((n, e) => n + (e.usage?.paid ?? 0), 0)),
      known: all.length === 0 || all.some((e) => e.usage !== null),
      byGroup,
      inUse: all.filter(chipHolds.in_use).length,
      changed: live.filter((e) => e.versions.length > 1).length,
      onEnrolment: all.filter(chipHolds.on_enrolment).length,
    },
  }
}

/** A fee's grades as the school reads them: "All grades", "Grade 1 – 5", or a list. */
export function gradeSpan(fee: { gradeLevels: string[] }, grades: readonly string[], label: (g: string) => string, allLabel: string): string {
  const own = fee.gradeLevels ?? []
  if (own.length === 0 || grades.every((g) => own.includes(g))) return allLabel
  const idx = own.map((g) => grades.indexOf(g)).filter((i) => i >= 0).sort((a, b) => a - b)
  const run = idx.length > 1 && idx.every((v, i) => i === 0 || v === idx[i - 1] + 1)
  if (run) return `${label(grades[idx[0]])} – ${label(grades[idx[idx.length - 1]])}`
  return own.map(label).join(', ')
}
