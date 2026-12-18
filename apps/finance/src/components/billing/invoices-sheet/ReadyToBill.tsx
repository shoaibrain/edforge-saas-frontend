/**
 * Invoices before the term's first bill (F-4a empty state): the term is ready
 * to bill, with what billing everyone would send from the fee setup (the
 * server's bulk preview over every class), and what each class will be billed.
 * Nothing goes out from here: both buttons open Bill students.
 */
import { ChevronRight, ReceiptText } from 'lucide-react'
import { useMemo } from 'react'
import { useTranslation } from '@edforge/i18n'
import { Button } from '@edforge/ui'
import { useBulkPreview, useFeeStructures } from '@edforge/finance-services'
import type { FeeStructure } from '@edforge/types'

export interface ReadyToBillProps {
  schoolId: string
  scope: string
  yearName: string | undefined
  grades: readonly string[]
  gradeLabel: (code: string | undefined) => string
  canCreate: boolean
  money: (amount: number) => string
  num: (n: number) => string
  onBill: () => void
}

const SHOWN = 4

export function ReadyToBill(p: ReadyToBillProps) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`invoicesSheet.ready.${key}`, o)
  const fees = useFeeStructures(p.schoolId).data
  const feeIds = useMemo(() => (Array.isArray(fees) ? (fees as FeeStructure[]) : []).filter((f) => f.isActive !== false).map((f) => f.id), [fees])
  const preview = useBulkPreview(
    p.schoolId,
    { selectionMode: 'grades', gradeLevels: [...p.grades], feeStructureIds: feeIds, academicYear: p.yearName, detail: 'lines' },
    { enabled: p.grades.length > 0 && feeIds.length > 0 && !!p.yearName },
  ).data
  const totals = preview?.totals
  const classes = useMemo(() => {
    const by = new Map<string, { students: number; total: number }>()
    for (const s of preview?.students ?? []) {
      if (s.status !== 'billable' || !s.gradeLevel) continue
      const row = by.get(s.gradeLevel) ?? { students: 0, total: 0 }
      row.students += 1
      row.total += s.total ?? 0
      by.set(s.gradeLevel, row)
    }
    return [...by.entries()].sort((a, b) => b[1].total - a[1].total)
  }, [preview?.students])

  return (
    <section className="mb-6 mt-2" aria-labelledby="ready-to-bill">
      <h2 id="ready-to-bill" className="m-0 mb-2 mt-1 text-2xl font-semibold leading-8 tracking-[-0.01em] text-text-primary">
        {k('title', { term: p.scope })}
      </h2>
      <div className="grid items-start gap-7 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div>
          <p className="m-0 mb-4 max-w-xl text-text-secondary">
            {totals && totals.invoices > 0
              ? k('body', { classes: p.num(classes.length || p.grades.length), students: p.num(totals.students), invoices: p.num(totals.invoices), amount: p.money(totals.total) })
              : k('bodyPlain')}
          </p>
          {p.canCreate ? (
            <>
              <div className="my-4 flex flex-wrap gap-2">
                <Button onClick={p.onBill}>
                  <ReceiptText className="h-4 w-4" aria-hidden="true" />
                  {k('all')}
                </Button>
                <Button variant="ghost" className="text-tint-ink hover:text-tint-ink" onClick={p.onBill}>
                  {k('one')}
                </Button>
              </div>
              <p className="m-0 text-phone-footnote text-text-secondary">{k('hint')}</p>
            </>
          ) : (
            <p className="m-0 text-phone-footnote text-text-secondary">{k('noRight')}</p>
          )}
        </div>
        {classes.length > 0 && (
          <div>
            <p className="m-0 mb-2 text-phone-footnote font-semibold text-text-secondary">{k('classes')}</p>
            <ul className="m-0 list-none overflow-hidden rounded-2xl bg-background-secondary p-0">
              {classes.slice(0, SHOWN).map(([grade, row]) => (
                <li key={grade} className="flex min-h-14 items-center gap-3 border-b-[0.5px] border-separator px-4 py-2 last:border-b-0">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm text-text-primary">{p.gradeLabel(grade)}</span>
                    <small className="block text-phone-footnote text-text-secondary">{k('students', { count: row.students, n: p.num(row.students) })}</small>
                  </span>
                  <span className="tabular-nums text-text-primary">{p.money(row.total)}</span>
                </li>
              ))}
              {classes.length > SHOWN && (
                <li>
                  <button type="button" onClick={p.onBill} className="flex min-h-12 w-full items-center gap-3 px-4 text-start text-sm text-text-secondary">
                    <span className="flex-1">{k('more', { count: classes.length - SHOWN, n: p.num(classes.length - SHOWN) })}</span>
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </li>
              )}
            </ul>
          </div>
        )}
      </div>
    </section>
  )
}
