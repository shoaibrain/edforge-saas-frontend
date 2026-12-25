/**
 * Each child under the agreement: their share and the standard it replaces,
 * how much of their invoice is paid, and the way to their account or to
 * collect what they owe.
 */
import { useTranslation } from '@edforge/i18n'
import { Button } from '@edforge/ui'
import type { AgreementStudentRef } from '@edforge/types'
import { StudentIdentity } from '../agreement-detail/AgreementDetailSections'
import type { PageStandard } from './page-model'

export interface AgreementChildrenProps {
  standard: PageStandard
  /** The server's resolved students; absent on older servers, which show ids. */
  students?: AgreementStudentRef[]
  money: (n: number) => string
  showProgress: boolean
  /** Absent for people who take no payments. */
  onTake?: (studentId: string, name: string) => void
}

export function AgreementChildren({ standard, students, money, showProgress, onTake }: AgreementChildrenProps) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`agreementPage.${key}`, o)
  const total = standard.agreed
  return (
    <section aria-labelledby="ag-kids" className="overflow-hidden rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))]">
      <div className="flex items-center gap-2 border-b border-[rgb(var(--border-secondary))] px-4 py-3">
        <h2 id="ag-kids" className="text-base font-bold text-[rgb(var(--text-primary))]">{k('kids.title')}</h2>
        <span className="text-xs font-bold text-[rgb(var(--text-tertiary))]">{standard.children.length}</span>
        <span className="flex-1" />
        <span className="text-sm text-[rgb(var(--text-secondary))]">{k('kids.sub', { total: money(total) })}</span>
      </div>
      <ul>
        {standard.children.map((c) => {
          const pct = c.billed > 0 ? Math.min(100, Math.round((c.paid / c.billed) * 100)) : 0
          return (
            <li key={c.studentId} className="grid grid-cols-1 items-center gap-3 border-t border-[rgb(var(--border-secondary))] px-4 py-3.5 first:border-t-0 md:grid-cols-[minmax(0,1.2fr)_minmax(0,0.9fr)_minmax(0,1.2fr)_auto]">
              <StudentIdentity student={students?.find((s) => s.studentId === c.studentId)} studentId={c.studentId} known={!!students} />
              <span className="text-right tabular-nums md:text-right">
                <b className="block text-base text-[rgb(var(--text-primary))]">{money(c.share)}</b>
                <span className="text-xs text-[rgb(var(--text-secondary))]">
                  {k('kids.share', { percent: total > 0 ? Math.round((c.share / total) * 100) : 0 })}
                  {c.standard > 0 && <> · <s>{k('kids.standard', { amount: money(c.standard) })}</s></>}
                </span>
              </span>
              <span>
                {showProgress && c.billed > 0 ? (
                  <>
                    <span className="flex h-1.5 overflow-hidden rounded-full bg-[rgb(var(--state-warning-bg))]" aria-hidden="true">
                      <span className="block h-full bg-[rgb(var(--tint))]" style={{ width: `${pct}%` }} />
                    </span>
                    <span className="mt-1 block text-xs tabular-nums text-[rgb(var(--text-secondary))]">
                      {c.owed > 0 ? k('kids.paidOwed', { paid: money(c.paid), owed: money(c.owed) }) : k('kids.paid', { paid: money(c.paid) })}
                    </span>
                    {c.owed === 0 && <span className="mt-1 inline-flex h-5 items-center rounded-full bg-[rgb(var(--tint-soft))] px-2 text-xs font-semibold text-[rgb(var(--tint-ink))]">{t('agreement.page.students.paidInFull')}</span>}
                  </>
                ) : (
                  <span className="text-xs text-[rgb(var(--text-secondary))]">{k('kids.notBilled')}</span>
                )}
              </span>
              <span className="flex justify-end gap-2">
                {c.owed > 0 && onTake && <Button size="sm" onClick={() => onTake(c.studentId, c.name)}>{k('kids.take', { amount: money(c.owed) })}</Button>}
              </span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
