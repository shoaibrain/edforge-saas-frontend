/**
 * Fees by grade, as the office reads them: pick a grade, then its fees, each
 * with how often and how much. A fee opens its quick look, where its price,
 * who pays it and retiring it live.
 */
import { ChevronRight, Plus } from 'lucide-react'
import { buttonVariants, cn, focusRingInset, useIsPhone } from '@edforge/ui'
import { appliesToGrade, perBill, type CatalogEntry } from '../../../lib/finance'
import { roundMoney } from '../../../utils/amount'

export interface GradeFeesProps {
  entries: readonly CatalogEntry[]
  grades: readonly string[]
  grade: string
  selectedId?: string
  gradeLabel: (g: string) => string
  money: (n: number) => string
  /** A fee's price in its row and a grade's in the list, without the currency sign. */
  figure: (n: number) => string
  k: (key: string, options?: Record<string, unknown>) => string
  onGrade: (g: string) => void
  onOpen: (row: CatalogEntry) => void
  onAdd: () => void
}

/** What every student pays first, then what some do, then what is paid once on joining. */
const TYPE_ORDER = ['tuition', 'hostel', 'transport', 'miscellaneous', 'admission']
const rank = (type: string) => (TYPE_ORDER.indexOf(type) + 1 || TYPE_ORDER.length + 1)

/** The row of grades scrolls so the chosen one shows. */
const keepInView = (el: HTMLButtonElement | null) => el?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })

/** The fees a grade is billed today: retired ones and test records are not a price. */
const feesOfGrade = (entries: readonly CatalogEntry[], grade: string) =>
  entries.filter((e) => e.fee.isActive && e.standing !== 'test' && appliesToGrade(e.fee, grade)).sort((a, b) => rank(a.fee.feeType) - rank(b.fee.feeType))

/** Who is billed it, in the school's words for the groups that have one. */
function whoPays({ fee }: CatalogEntry): string {
  if (fee.autoApplyOnEnrollment) return 'new'
  if (fee.assignmentMode !== 'opt_in') return 'everyone'
  return fee.feeType === 'hostel' ? 'boarders' : fee.feeType === 'transport' ? 'riders' : 'optIn'
}

/** What every student of the grade is billed each month: an opt-in tuition is only some of theirs. */
const monthlyTuition = (entries: readonly CatalogEntry[], grade: string) =>
  roundMoney(feesOfGrade(entries, grade).reduce((n, e) => (e.fee.feeType === 'tuition' && e.fee.frequency === 'monthly' && e.fee.assignmentMode !== 'opt_in' ? n + perBill(e.fee) : n), 0))

const CARD = 'overflow-hidden rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))]'
const ROW = cn('ef-press flex w-full items-center gap-3 border-b border-[rgb(var(--separator))] px-4 py-2.5 text-left last:border-b-0', focusRingInset)

export function GradeFees(p: GradeFeesProps) {
  const phone = useIsPhone()
  const rows = feesOfGrade(p.entries, p.grade)
  const tuition = monthlyTuition(p.entries, p.grade)
  const gradeFigure = (g: string) => {
    const n = monthlyTuition(p.entries, g)
    return n > 0 ? p.figure(n) : p.k('byGrade.noTuition')
  }
  const how = (e: CatalogEntry) => {
    const who = whoPays(e)
    const students = e.fee.assignmentMode === 'opt_in' ? e.usage?.students : undefined
    return [
      p.k(`byGrade.how.${e.fee.frequency}`),
      p.k(`byGrade.who.${who}`),
      students ? p.k('byGrade.students', { count: students }) : undefined,
    ]
      .filter(Boolean)
      .join(' · ')
  }

  const fees = (
    <div>
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2 px-1">
        <h2 className="m-0 font-display text-lg font-semibold text-[rgb(var(--text-primary))]">{p.gradeLabel(p.grade)}</h2>
        <span className="text-sm tabular-nums text-[rgb(var(--text-secondary))]">{tuition > 0 ? p.k('byGrade.tuition', { amount: p.money(tuition) }) : p.k('byGrade.noTuition')}</span>
      </div>
      {rows.length === 0 ? (
        <p className="m-0 px-1 text-sm text-[rgb(var(--text-secondary))]">{p.k('byGrade.none')}</p>
      ) : (
        <div className={CARD}>
          {rows.map((e) => (
            <button key={e.key} type="button" data-row-id={e.fee.id} aria-current={p.selectedId === e.fee.id || undefined} onClick={() => p.onOpen(e)} className={cn(ROW, 'min-h-14', p.selectedId === e.fee.id && 'bg-[rgb(var(--background-tertiary))]')}>
              <span className="min-w-0 flex-1">
                <span className="block text-[rgb(var(--text-primary))]">{e.fee.name}</span>
                <span className="block text-phone-footnote text-[rgb(var(--text-secondary))]">{how(e)}</span>
              </span>
              <span className="flex-none tabular-nums text-[rgb(var(--text-primary))]">{p.figure(perBill(e.fee))}</span>
              <ChevronRight aria-hidden="true" className="h-4 w-4 flex-none text-[rgb(var(--text-tertiary))]" />
            </button>
          ))}
        </div>
      )}
      <button type="button" className={cn(buttonVariants({ variant: 'ghost' }), 'mt-3')} onClick={p.onAdd}>
        <Plus aria-hidden="true" className="h-4 w-4" />
        {p.k('byGrade.add')}
      </button>
      <p className="mx-1 mt-3 mb-0 text-phone-footnote text-[rgb(var(--text-secondary))]">{p.k('byGrade.hint')}</p>
    </div>
  )

  if (phone) {
    return (
      <div>
        <div role="group" aria-label={p.k('byGrade.grades')} className="mb-3 flex gap-2 overflow-x-auto pb-1">
          {p.grades.map((g) => (
            <button key={g} ref={g === p.grade ? keepInView : undefined} type="button" aria-pressed={g === p.grade} onClick={() => p.onGrade(g)} className={cn('ef-press min-h-11 flex-none rounded-full px-3.5 text-sm font-semibold', g === p.grade ? 'bg-[rgb(var(--tint))] text-[rgb(var(--on-tint))]' : 'bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-primary))]')}>
              {p.gradeLabel(g)}
            </button>
          ))}
        </div>
        {fees}
      </div>
    )
  }
  return (
    <div className="grid grid-cols-[240px_minmax(0,1fr)] items-start gap-5">
      <div role="group" aria-label={p.k('byGrade.grades')} className={CARD}>
        {p.grades.map((g) => (
          <button key={g} type="button" aria-pressed={g === p.grade} onClick={() => p.onGrade(g)} className={cn(ROW, 'min-h-12 justify-between', g === p.grade && 'bg-[rgb(var(--background-tertiary))]')}>
            <span className="text-sm text-[rgb(var(--text-primary))]">{p.gradeLabel(g)}</span>
            <span className="text-sm tabular-nums text-[rgb(var(--text-secondary))]">{gradeFigure(g)}</span>
          </button>
        ))}
      </div>
      {fees}
    </div>
  )
}
