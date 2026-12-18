/**
 * One fee at a glance: its price per bill and per year, who pays it, what it
 * billed this year and the agreements that bill its type instead (the
 * server's usage summary), its price history, and what can be done with it:
 * edit, retire (it billed), delete (the server says it never did), or bring a
 * retired fee back. Without the summary it shows no billed figure and offers Retire.
 */
import { useTranslation } from '@edforge/i18n'
import { Button, QuickLookPanel } from '@edforge/ui'
import { useFeeStructureVersions } from '@edforge/finance-services'
import { dayLabel, feeGroupOf, perBill, priceHistory, yearlyOf, type CalendarKind, type CatalogEntry } from '../../../lib/finance'
import { gradeSpan } from './fees-view'

export type FeeAction = 'edit' | 'price' | 'retire' | 'copies' | 'delete' | 'restore' | 'assign'

export function FeeQuickLook({ row, schoolId, grades, calendar, lang, money, gradeLabel, onClose, returnFocus, onAction }: {
  row: CatalogEntry
  schoolId: string
  grades: readonly string[]
  calendar: CalendarKind
  lang: 'en' | 'ne'
  money: (n: number) => string
  gradeLabel: (g: string) => string
  onClose: () => void
  returnFocus: () => void
  onAction: (a: FeeAction) => void
}) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`feesPage.${key}`, o)
  const fee = row.fee
  const versions = priceHistory(useFeeStructureVersions(schoolId, fee.id).data ?? row.versions)
  const u = row.usage
  const recurring = fee.frequency === 'monthly' || fee.frequency === 'quarterly'
  const taxed = fee.taxType && fee.taxType !== 'none' && Number(fee.taxRate) > 0
  const notes = [
    row.standing === 'test' && k('quick.noteTest'),
    row.copies > 1 && k('quick.noteCopies', { count: row.copies }),
    fee.frequency === 'quarterly' && k('quick.noteQuarterly'),
    taxed && k('quick.noteTax'),
    row.standing === 'retired' && k('quick.noteRetired'),
  ].filter(Boolean) as string[]
  // Delete only for a fee the server says never billed (no invoice, no draft); any doubt, Retire.
  const end: FeeAction = row.standing === 'retired' ? 'restore' : u && u.invoices === 0 && u.billed === 0 && u.drafts === 0 && (row.standing === 'never_billed' || row.standing === 'test') ? 'delete' : 'retire'
  return (
    <QuickLookPanel
      label={k('quick.label')}
      title={<span className="truncate font-sans text-sm font-semibold text-[rgb(var(--text-primary))]">{fee.name}</span>}
      status={<span className="text-xs font-semibold text-[rgb(var(--text-secondary))]">{k(`groups.${feeGroupOf(fee)}`)}</span>}
      onClose={onClose}
      closeLabel={k('quick.close')}
      returnFocus={returnFocus}
      top={
        <>
          {fee.description && <span className="text-sm text-[rgb(var(--text-secondary))]">{fee.description}</span>}
          <span className="flex items-baseline gap-2">
            <b className="text-2xl font-bold tabular-nums text-[rgb(var(--text-primary))]">{money(perBill(fee))}</b>
            <span className="text-sm text-[rgb(var(--text-secondary))]">{k(`per.${fee.frequency}`)}{taxed ? ` · ${k('tags.tax', { type: fee.taxType, rate: fee.taxRate })}` : ''}</span>
          </span>
          <span className="text-sm text-[rgb(var(--text-secondary))]">{fee.frequency === 'one_time' ? k('quick.once') : k('quick.year', { amount: money(yearlyOf(fee)) })}{recurring && fee.frequency === 'quarterly' ? ` · ${k('quick.fourBills')}` : ''}</span>
        </>
      }
      actions={
        <div className="flex flex-wrap gap-2">
          {row.standing !== 'retired' && row.standing !== 'test' && fee.isActive && <Button className="flex-1" onClick={() => onAction('price')}>{k('quick.price')}</Button>}
          {row.standing !== 'retired' && <Button variant="secondary" onClick={() => onAction('edit')}>{k('quick.edit')}</Button>}
          {fee.assignmentMode === 'opt_in' && fee.isActive && <Button variant="outline" onClick={() => onAction('assign')}>{k('quick.assign')}</Button>}
          {<Button variant={end === 'restore' ? 'primary' : 'outline'} onClick={() => onAction(end)}>{k(`quick.${end}`)}</Button>}
          {row.copies > 1 && row.standing !== 'retired' && <Button variant="outline" className="w-full" onClick={() => onAction('copies')}>{k('quick.copies', { count: row.copies - 1 })}</Button>}
        </div>
      }
    >
      {notes.map((n) => <div key={n} role="note" className="rounded-xl bg-[rgb(var(--state-warning-bg))] px-3 py-2.5 text-sm text-[rgb(var(--state-warning-fg))]">{n}</div>)}
      <Block title={k('quick.who')}>
        <Line a={gradeSpan(fee, grades, gradeLabel, k('table.allGrades'))} b={fee.assignmentMode === 'opt_in' ? k('quick.assignedOnly') : fee.enrollmentTypes?.length ? k('tags.newOnly') : fee.frequency === 'one_time' ? k('quick.whenBilled') : k('quick.everyChild')} />
        {fee.autoApplyOnEnrollment && <Line a={k('tags.onEnrolment')} b="" />}
        {fee.proRateOnMidTermEntry && <Line a={k('quick.proRate')} b="" />}
      </Block>
      {u && (
        <Block title={k('quick.thisYear')}>
        {u.billed > 0 ? (
          <>
            <Line a={k('quick.billedTo', { count: u.students })} b={money(u.billed)} />
            <Line a={k('quick.paid')} b={`${Math.round((u.paid / u.billed) * 100)}% · ${k('quick.estimate')}`} />
          </>
        ) : u.drafts === 0 ? (
          <Line a={k('table.neverBilled')} b="" />
        ) : null}
        {u.drafts > 0 && <Line a={k('quick.drafts', { count: u.drafts })} b={money(u.draftTotal)} />}
        {u.agreements !== undefined && <Line a={k('quick.agreements')} b={u.agreements > 0 ? k('quick.agreementsCount', { count: u.agreements }) : k('quick.none')} />}
      </Block>
      )}
      <Block title={k('quick.history')}>
        <ol className="flex flex-col gap-1.5 text-sm">
          {versions.map((v, i) => (
            <li key={v.id} className="flex items-start justify-between gap-3">
              <span className="text-[rgb(var(--text-secondary))]">
                <b className="text-[rgb(var(--text-primary))]">v{v.n}</b>{' '}
                {money(perBill(v))}{v.effectiveFrom ? ` · ${k('quick.from', { date: dayLabel(v.effectiveFrom, calendar, lang) })}` : ''}
                {i > 0 && versions[i - 1].effectiveFrom ? ` · ${k('quick.replaced', { date: dayLabel(versions[i - 1].effectiveFrom as string, calendar, lang) })}` : v.effectiveTo ? ` – ${dayLabel(v.effectiveTo, calendar, lang)}` : ''}
              </span>
              {i === 0 && v.isActive && <span className="text-xs font-semibold text-[rgb(var(--area-academics-ink))]">{k('quick.now')}</span>}
            </li>
          ))}
        </ol>
      </Block>
    </QuickLookPanel>
  )
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">{title}</p>
      <div className="flex flex-col gap-1.5 text-sm">{children}</div>
    </div>
  )
}

function Line({ a, b }: { a: string; b: string }) {
  return (
    <span className="flex justify-between gap-3">
      <span className="text-[rgb(var(--text-primary))]">{a}</span>
      {b && <span className="tabular-nums text-[rgb(var(--text-secondary))]">{b}</span>}
    </span>
  )
}
