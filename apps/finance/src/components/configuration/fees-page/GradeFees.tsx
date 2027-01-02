/**
 * Fees by grade, as the office reads them: pick a grade, then its fees, each
 * with how often and how much. An open fee says which grades pay it and holds
 * what can be done with it, so there is no second list by fee.
 */
import { ChevronDown, ChevronRight, Plus } from 'lucide-react'
import { buttonVariants, cn, focusRingInset, useIsPhone } from '@edforge/ui'
import { canDelete, feesOfGrade, gradeSpan, monthlyTuition, whoPays } from './grade-fees'
import { perBill, type CatalogEntry } from '../../../lib/finance'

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
  /** A year that has ended: prices to read, nothing to change. */
  readOnly?: boolean
  onAction: (row: CatalogEntry, action: FeeAction) => void
  /** Offered only when a fee was stopped and can come back. */
  onStopped?: () => void
}

export type FeeAction = 'price' | 'edit' | 'assign' | 'stop' | 'delete'

/** The row of grades scrolls so the chosen one shows. */
const keepInView = (el: HTMLButtonElement | null) => el?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })

/** The kit's plain list: one surface, no rule between rows. */
const CARD = 'ef-group overflow-hidden rounded-xl bg-background-secondary'
const ROW = cn('ef-press flex w-full items-center gap-3 px-4 py-2 text-left', focusRingInset)
const QUIET = cn(buttonVariants({ variant: 'ghost' }), 'text-[rgb(var(--tint))]')
const CHOSEN = 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]'

export function GradeFees(p: GradeFeesProps) {
  const phone = useIsPhone()
  const rows = feesOfGrade(p.entries, p.grade)
  const tuition = monthlyTuition(p.entries, p.grade)
  // A grade whose tuition bills each term or year has tuition, but no monthly figure to name.
  const noTuition = (g: string) => (feesOfGrade(p.entries, g).some((e) => e.fee.feeType === 'tuition') ? '' : p.k('byGrade.noTuition'))
  const gradeFigure = (g: string) => {
    const n = monthlyTuition(p.entries, g)
    return n > 0 ? p.figure(n) : noTuition(g)
  }
  const how = (e: CatalogEntry) => {
    const who = whoPays(e)
    const students = e.fee.assignmentMode === 'opt_in' ? e.usage?.students : undefined
    return [
      p.k(`byGrade.how.${e.fee.amountVaries ? 'varies' : e.fee.frequency}`),
      p.k(`byGrade.who.${e.fee.amountVaries && who === 'optIn' ? 'asks' : who}`),
      students ? p.k('byGrade.students', { count: students }) : undefined,
    ]
      .filter(Boolean)
      .join(' · ')
  }

  const fees = (
    <div>
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2 px-1">
        <h2 className="m-0 font-display text-lg font-semibold text-[rgb(var(--text-primary))]">{p.gradeLabel(p.grade)}</h2>
        <span className="text-sm tabular-nums text-[rgb(var(--text-secondary))]">{tuition > 0 ? p.k('byGrade.tuition', { amount: p.money(tuition) }) : noTuition(p.grade)}</span>
      </div>
      {rows.length === 0 ? (
        <p className="m-0 px-1 text-sm text-[rgb(var(--text-secondary))]">{p.k('byGrade.none')}</p>
      ) : (
        <div className={CARD}>
          {rows.map((e) => {
            const open = !p.readOnly && p.selectedId === e.fee.id
            const Chevron = open ? ChevronDown : ChevronRight
            const text = (
              <>
                <span className="min-w-0 flex-1">
                  <span className="block text-base leading-5.5 font-medium text-text-primary">{e.fee.name}</span>
                  <span className="block text-phone-footnote leading-4.5 text-text-secondary">{how(e)}</span>
                </span>
                <span className="flex-none tabular-nums text-[rgb(var(--text-primary))]">{e.fee.amountVaries ? p.k('byGrade.varies') : p.figure(perBill(e.fee))}</span>
              </>
            )
            if (p.readOnly) {
              return <div key={e.key} data-row-id={e.fee.id} className="flex min-h-14 w-full items-center gap-3 px-4 py-2">{text}</div>
            }
            return (
              <div key={e.key}>
                <button type="button" data-row-id={e.fee.id} aria-expanded={open} onClick={() => p.onOpen(e)} className={cn(ROW, 'min-h-14')}>
                  {text}
                  <Chevron aria-hidden="true" className="h-4.5 w-4.5 flex-none text-text-primary" />
                </button>
                {open && (
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-4 pb-2">
                    <span className="mr-auto text-phone-footnote text-text-secondary">{gradeSpan(e.fee, p.grades, p.gradeLabel, p.k('byGrade.everyGrade'))}</span>
                    {/* With no set price there is no price to change, and the edit page asks for one. */}
                    {!e.fee.amountVaries && (
                      <>
                        <button type="button" className={QUIET} onClick={() => p.onAction(e, 'price')}>{p.k('quick.price')}</button>
                        <button type="button" className={QUIET} onClick={() => p.onAction(e, 'edit')}>{p.k('quick.edit')}</button>
                      </>
                    )}
                    {e.fee.assignmentMode === 'opt_in' && <button type="button" className={QUIET} onClick={() => p.onAction(e, 'assign')}>{p.k('quick.assign')}</button>}
                    <button type="button" className={QUIET} onClick={() => p.onAction(e, canDelete(e) ? 'delete' : 'stop')}>{p.k(canDelete(e) ? 'quick.delete' : 'byGrade.stop')}</button>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
      {!p.readOnly && (
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className={QUIET} onClick={p.onAdd}>
            <Plus aria-hidden="true" className="h-4 w-4" />
            {p.k('byGrade.add')}
          </button>
          {p.onStopped && <button type="button" className={QUIET} onClick={p.onStopped}>{p.k('byGrade.stopped')}</button>}
        </div>
      )}
      <p className="mx-1 mt-3 mb-0 text-phone-footnote text-[rgb(var(--text-secondary))]">{p.k(p.readOnly ? 'byGrade.ended' : 'byGrade.hint')}</p>
    </div>
  )

  if (phone) {
    return (
      <div>
        <div role="group" aria-label={p.k('byGrade.grades')} className="-mt-1.5 mb-1.5 flex gap-2 overflow-x-auto">
          {p.grades.map((g) => (
            <button key={g} ref={g === p.grade ? keepInView : undefined} type="button" aria-pressed={g === p.grade} onClick={() => p.onGrade(g)} className="ef-press flex min-h-11 flex-none items-center">
              {/* The pill is drawn 32 tall; the button keeps the 44 tap area. */}
              <span className={cn('flex h-8 items-center rounded-full px-3.5 text-sm font-semibold', g === p.grade ? CHOSEN : 'text-[rgb(var(--text-primary))]')}>{p.gradeLabel(g)}</span>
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
          <button key={g} type="button" aria-pressed={g === p.grade} onClick={() => p.onGrade(g)} className={cn(ROW, 'min-h-12 justify-between', g === p.grade && CHOSEN)}>
            <span className="text-sm">{p.gradeLabel(g)}</span>
            <span className="text-sm tabular-nums text-[rgb(var(--text-secondary))]">{gradeFigure(g)}</span>
          </button>
        ))}
      </div>
      {fees}
    </div>
  )
}
