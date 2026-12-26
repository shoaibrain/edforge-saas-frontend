/**
 * Collections: is this year's money coming in, and which classes are behind?
 * What is still out by the month billed, how the money came in, and the classes
 * with the most still out. A read that fails says so; no figure stands in for it.
 */
import { useState, type ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { Check, Download, FileClock, Printer } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { useFinanceFlag } from '@edforge/abac'
import { isoDateInTimeZone } from '@edforge/date-utils'
import { MoreMenu, Button, cn, focusRingInset, InlineAlert, NativeSelect, Skeleton, useIsPhone } from '@edforge/ui'
import { useAcademicYears, useDashboardSummary } from '@edforge/finance-services'
import { useAppStore } from '../../../stores/app.store'
import { useFinanceSettings, useFinanceSettingsReady } from '../../../layouts/FinanceLayout'
import { useYearLabel } from '../../../hooks/useYearLabel'
import { useCurrency } from '@edforge/types/use-currency'
import { calendarKind, dayLabel, monthName, monthOf } from '../../../lib/finance/calendar'
import { methodShares } from '../../overview/overview-view'
import { gradeLabelOf } from '../../billing/generate-invoice/labels'
import { downloadCsv } from '../../billing/audit/audit-export'
import { AuditExportDialog } from '../../billing/audit/AuditExportDialog'
import { collectionsCsv, type Block } from './export'
import { PrintSheet } from './PrintSheet'
import { classRows, monthsOut, totals, type CollectionsSummary } from './model'

const CARD = 'rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] p-5'
const SUB = 'text-sm text-[rgb(var(--text-secondary))]'
const CLASSES = 8

/** The school's name as the shell's school list holds it (`['schools', tenantId]`, read on boot). */
function useSchoolName(schoolId: string): string {
  const queryClient = useQueryClient()
  for (const [, data] of queryClient.getQueriesData<unknown>({ queryKey: ['schools'] })) {
    if (!Array.isArray(data)) continue
    const row = (data as Array<{ id?: string; schoolId?: string; name?: string; schoolName?: string } | null>).find((s) => s?.id === schoolId || s?.schoolId === schoolId)
    const name = row?.name ?? row?.schoolName
    if (name) return name
  }
  return ''
}

export function CollectionsPage() {
  const { t, i18n } = useTranslation('payments')
  const c = (key: string, o?: Record<string, unknown>) => t(`collectionsPage.${key}`, o)
  const phone = useIsPhone()
  const navigate = useNavigate()
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? ''
  const settings = useFinanceSettings()
  const settingsReady = useFinanceSettingsReady()
  const { formatWhole } = useCurrency(settings, { platformLanguage: i18n.language })
  const kind = calendarKind(settings.calendarSystem)
  const lang = i18n.language === 'ne' ? 'ne' : 'en'
  const contract = useFinanceFlag('finS6Contracts')

  const yearsQuery = useAcademicYears(schoolId)
  const years = yearsQuery.data ?? []
  const [yearId, setYearId] = useState('')
  const year = years.find((y) => y.yearId === yearId) ?? years.find((y) => y.isCurrent) ?? years[0]
  const { label } = useYearLabel()
  const [feeType, setFeeType] = useState('')
  const [everyClass, setEveryClass] = useState(false)
  const schoolName = useSchoolName(schoolId)
  const base = { academicYear: year?.name, ...(contract && year ? { academicYearId: year.yearId } : {}) }
  const all = useDashboardSummary(schoolId, base, { enabled: !!year })
  // The fee filter narrows only the class table; the rest of the page stays on every fee.
  const narrowed = useDashboardSummary(schoolId, { ...base, ...(feeType ? { feeType } : {}) } as typeof base, { enabled: !!year && !!feeType })

  const [auditOpen, setAuditOpen] = useState(false)
  const todayIso = isoDateInTimeZone(settings.timezone, new Date())
  // Export audit sits in the new Finance overview's place for the people who had it: a computer or tablet.
  const audit = { label: c('exportAudit'), icon: <FileClock className="h-4 w-4" aria-hidden="true" />, onSelect: () => setAuditOpen(true) }
  // It doesn't wait for the report: with no figures to export, the menu holds the audit alone.
  const auditOnly = schoolId && !phone ? <MoreMenu label={c('export')} text={c('export')} items={[audit]} /> : undefined

  const yearChoice = years.length > 1 && year && (
    <NativeSelect
      aria-label={c('year')}
      value={year.yearId}
      onChange={(v) => {
        if (v) setYearId(v)
        setFeeType('')
        setEveryClass(false)
      }}
      options={years.map((y) => ({ value: y.yearId, label: label(y) }))}
      selectClassName="min-h-11"
    />
  )
  const title = (actions?: ReactNode) => (
    <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div>
        {schoolName && <p className={cn(SUB, 'm-0')}>{schoolName}</p>}
        <h1 className="m-0 font-display text-2xl font-semibold text-[rgb(var(--text-primary))]">{c('title')}</h1>
        {year && <p className={cn(SUB, 'm-0 mt-1')}>{c('sub', { year: label(year) })}</p>}
        {!!all.dataUpdatedAt && <p className={cn(SUB, 'm-0')}>{c('asOf', { date: new Intl.DateTimeFormat(lang === 'ne' ? 'ne-NP' : 'en-US', { hour: 'numeric', minute: '2-digit', timeZone: settings.timezone || undefined }).format(all.dataUpdatedAt) })}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {yearChoice}
        {actions}
      </div>
    </header>
  )
  const page = (body: ReactNode, actions?: ReactNode) => (
    <div className="mx-auto max-w-6xl p-4 md:p-6">
      {title(actions ?? auditOnly)}
      {body}
      {auditOpen && <AuditExportDialog schoolId={schoolId} settings={settings} today={todayIso} onClose={() => setAuditOpen(false)} />}
    </div>
  )

  if (!schoolId) return page(<p className={SUB}>{t('studentAccount.selectSchool')}</p>)
  const failed = yearsQuery.isError || all.isError
  if (failed) {
    return page(
      <InlineAlert variant="danger">
        <span className="flex flex-wrap items-center gap-3">
          {c('failed')}
          <button type="button" className="font-semibold underline" onClick={() => void Promise.all([yearsQuery.refetch(), ...(year ? [all.refetch()] : [])])}>
            {c('retry')}
          </button>
        </span>
      </InlineAlert>,
    )
  }
  if (yearsQuery.isSuccess && !year) return page(<p className={SUB}>{c('noYear')}</p>)
  if (!settingsReady || !all.data) return page(<Skeleton className="h-72 w-full" />)

  const summary = all.data as CollectionsSummary
  const { billed, out, inPct } = totals(summary)
  // An answer without its totals is a failed read, not a paid-up school.
  if (!Number.isFinite(billed) || !Number.isFinite(out)) return page(<InlineAlert variant="danger">{c('failed')}</InlineAlert>)
  // A read that stopped short states no total and no "paid": part of a sum is not the sum.
  if (summary.truncated) return page(<InlineAlert variant="warning">{c('partial')}</InlineAlert>)
  if (billed <= 0) return page(<p className={SUB}>{c('empty')}</p>)

  const months = monthsOut(summary)
  // A phone draws the months already paid as one column, so the ones still out have room.
  const paidFirst = months ? months.findIndex((m) => m.out > 0) : -1
  const paidRun = paidFirst < 0 ? (months?.length ?? 0) : paidFirst
  const short = (start: string) => monthName(monthOf(start, kind), kind, lang).slice(0, 3)
  const columns = (months ?? []).map((m) => ({ ...m, name: short(m.startDate) }))
  if (phone && paidRun > 1) columns.splice(0, paidRun, { ...columns[0]!, name: `${columns[0]!.name}–${columns[paidRun - 1]!.name}` })
  const max = Math.max(1, ...(months?.map((m) => m.out) ?? []))
  const notDue = summary.notDueByFee?.filter((f) => f.amount > 0) ?? []
  const methods = methodShares(summary.paymentsByGatewayAmount)
  const cash = methods?.find((m) => m.method === 'cash')

  // The server says which fee it narrowed to; a table it did not narrow is never shown under a fee's name.
  const table = feeType ? (narrowed.data as CollectionsSummary | undefined) : summary
  const tableReady = !feeType || table?.bySectionFeeType === feeType
  const tablePartial = !!feeType && !!table?.truncated
  const rows = table && tableReady && !tablePartial ? classRows(table) : []
  const canFilter = !!summary.notDueByFee && !!summary.bySection && summary.byFeeType.length > 1
  const shown = everyClass ? rows : rows.slice(0, CLASSES)
  const open = (grade: string) => void navigate({ to: '/accounts', search: { grade } })
  const className = (grade: string, section: string | null) => [gradeLabelOf(grade, t), section].filter(Boolean).join(' ')
  const feeName = (type: string) => t(`feesPage.groups.${type}`, { defaultValue: type })

  const today = dayLabel(isoDateInTimeZone(settings.timezone, new Date()), kind, lang)
  // Which months the money is from, said only when the months add up to the whole of it.
  const inMonths = months && months.length > 0 && Math.round(months.reduce((n, m) => n + m.out, 0)) === Math.round(out)
  const long = (start: string) => monthName(monthOf(start, kind), kind, lang)
  const late = months?.filter((m) => m.out > 0) ?? []
  const lead =
    out <= 0
      ? c('allPaid')
      : [
          inMonths && late.length > 1
            ? c('stillOutFrom', { amount: formatWhole(out), from: long(late[0]!.startDate), to: long(late[late.length - 1]!.startDate) })
            : c('stillOut', { amount: formatWhole(out) }),
          inMonths && paidRun > 1 ? c('paidThrough', { from: long(months![0]!.startDate), to: long(months![paidRun - 1]!.startDate) }) : '',
        ]
          .filter(Boolean)
          .join(' ')

  const notes = [
    inPct !== null ? c('cameIn', { pct: inPct, billed: formatWhole(billed) }) : '',
    ...notDue.map((f) => c('notDue', { fee: f.name ?? f.feeType, amount: formatWhole(f.amount), date: dayLabel(f.firstDueDate, kind, lang) })),
  ].filter(Boolean)

  const blocks: Block[] = [
    [[schoolName], [c('title'), year ? c('sub', { year: label(year) }) : ''], [c('asOf', { date: today })], [lead], ...notes.map((n) => [n])],
    [[c('billed'), formatWhole(billed)], [c('out'), formatWhole(out)]],
    months ? [[c('file.month'), c('out'), c('file.bills'), c('file.days')], ...columns.map((m) => [m.name, m.out > 0 ? formatWhole(m.out) : c('paidInFull'), m.out > 0 ? m.bills || '' : '', m.out > 0 ? m.daysLate || '' : ''])] : [],
    methods ? [[c('how'), c('file.amount'), '%'], ...methods.map((m) => [c(`methods.${m.method}`), formatWhole(m.amount), `${m.pct}%`])] : [],
    shown.length > 0
      ? [
          [feeType ? `${c('classes')} (${feeName(feeType)})` : c('classes')],
          [c('class'), c('billed'), c('out'), c('who')],
          ...shown.map((r) => [className(r.grade, r.section), formatWhole(r.billed), formatWhole(r.out), r.late?.join(', ') ?? '']),
          ...(rows.length > shown.length ? [[c('showing', { shown: shown.length, total: rows.length })]] : []),
        ]
      : [],
  ]
  const download = () => downloadCsv(collectionsCsv(blocks), `collections-${isoDateInTimeZone(settings.timezone, new Date())}.csv`)
  // A fee still being read, or one that failed, must not go on paper as if it were the whole table.
  const settled = !feeType || (!!narrowed.data && !narrowed.isError && !tablePartial)
  const actions = (
    <div className="flex gap-2">
      {phone ? (
        <Button variant="outline" className="max-lg:h-11" onClick={download} disabled={!settled}>
          <Download aria-hidden="true" className="mr-1.5 h-4 w-4" />
          {c('export')}
        </Button>
      ) : (
        <MoreMenu
          label={c('export')}
          text={c('export')}
          items={[
            { label: c('exportReport'), icon: <Download className="h-4 w-4" aria-hidden="true" />, onSelect: download, disabled: !settled, disabledReason: settled ? undefined : c('exportWaits') },
            audit,
          ]}
        />
      )}
      <Button variant="outline" className="max-lg:h-11" onClick={() => window.print()} disabled={!settled}>
        <Printer aria-hidden="true" className="mr-1.5 h-4 w-4" />
        {c('print')}
      </Button>
    </div>
  )

  return page(
    <>
      {settled && <PrintSheet blocks={blocks} />}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-5">
        <section className={CARD} aria-label={c('chart')}>
          <p className="m-0 text-lg leading-6.5 font-medium text-[rgb(var(--text-primary))]">
            {lead}
          </p>
          <p className={cn(SUB, 'mt-1 mb-6')}>{notes.join(' ')}</p>
          {months ? (
            <ul className="m-0 flex list-none items-end gap-2 p-0 md:gap-3.5">
              {columns.map((m) => (
                <li key={m.month} className="flex min-w-0 flex-1 flex-col items-center gap-1.5 text-center text-xs">
                  <span className="font-semibold tabular-nums">{m.out > 0 ? formatWhole(m.out) : ''}</span>
                  {m.out > 0 ? (
                    <span aria-hidden="true" className="w-full max-w-14 rounded-t-md bg-[rgb(var(--text-secondary))]" style={{ height: Math.max(6, Math.round((m.out / max) * 104)) }} />
                  ) : (
                    <span aria-hidden="true" className="flex h-7 w-full max-w-14 items-center justify-center border-b border-dashed border-[rgb(var(--separator))] text-[rgb(var(--text-tertiary))]">
                      <Check className="h-4 w-4" />
                    </span>
                  )}
                  <span className="text-[rgb(var(--text-secondary))]">{m.name}</span>
                  <span className="text-[rgb(var(--text-tertiary))]">{m.out <= 0 ? c('paidInFull') : m.bills ? c('lateBills', { count: m.bills }) : ''}</span>
                  <span className="text-[rgb(var(--text-secondary))]">{m.out > 0 && m.daysLate ? c('daysLate', { count: m.daysLate }) : ''}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className={cn(SUB, 'm-0')}>{c('noMonths')}</p>
          )}
        </section>

        <section className={CARD} aria-labelledby="how-title">
          <h2 id="how-title" className="m-0 text-base font-semibold text-[rgb(var(--text-primary))]">{c('how')}</h2>
          {methods ? (
            <>
              {cash && <p className={cn(SUB, 'mt-1 mb-2')}>{c('cashShare', { pct: cash.pct })}</p>}
              <dl className="m-0">
                {methods.map((m) => (
                  <div key={m.method} className="flex items-baseline justify-between gap-3 border-t border-[rgb(var(--separator))] py-2.5 text-sm first:border-t-0">
                    <dt>{c(`methods.${m.method}`)}</dt>
                    <dd className="m-0 flex gap-4 tabular-nums">
                      <b className="font-semibold">{formatWhole(m.amount)}</b>
                      <span className="w-10 text-right text-[rgb(var(--text-secondary))]">{m.pct}%</span>
                    </dd>
                  </div>
                ))}
              </dl>
            </>
          ) : (
            <p className={cn(SUB, 'mt-2 mb-0')}>{c('noMoney')}</p>
          )}
        </section>
      </div>

      <section className="mt-6" aria-labelledby="classes-title">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-1">
          <h2 id="classes-title" className="m-0 font-display text-lg font-semibold text-[rgb(var(--text-primary))]">{c('classes')}</h2>
          {canFilter && (
            <label className="flex items-center gap-2 text-sm text-[rgb(var(--text-secondary))]">
              {c('fee')}
              <NativeSelect
                aria-label={c('fee')}
                value={feeType || 'every'}
                onChange={(v) => setFeeType(!v || v === 'every' ? '' : v)}
                options={[{ value: 'every', label: c('everyFee') }, ...summary.byFeeType.map((f) => ({ value: f.feeType, label: feeName(f.feeType) }))]}
                selectClassName="min-h-11"
              />
            </label>
          )}
        </div>
        {feeType && narrowed.isError ? (
          <InlineAlert variant="danger">{c('failed')}</InlineAlert>
        ) : feeType && !narrowed.data ? (
          <Skeleton className="h-40 w-full" />
        ) : tablePartial ? (
          <InlineAlert variant="warning">{c('partial')}</InlineAlert>
        ) : !tableReady ? (
          <p className={SUB}>{c('feeUnavailable')}</p>
        ) : rows.length === 0 ? (
          <p className={SUB}>{c('noClasses')}</p>
        ) : (
          <div className="overflow-hidden rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))]">
            {!phone && (
              <div className="grid grid-cols-[minmax(0,1fr)_120px_120px_minmax(0,1.4fr)] gap-4 px-4 py-2 text-xs font-semibold text-[rgb(var(--text-secondary))]">
                <span>{c('class')}</span>
                <span className="text-right">{c('billed')}</span>
                <span className="text-right">{c('out')}</span>
                <span>{rows[0]!.late ? c('who') : ''}</span>
              </div>
            )}
            {shown.map((r) => (
              <button
                key={r.key}
                type="button"
                data-row-id={r.key}
                onClick={() => open(r.grade)}
                className={cn(
                  'ef-press grid min-h-11 w-full items-center gap-4 border-t border-[rgb(var(--separator))] px-4 py-2 text-left text-sm tabular-nums',
                  phone ? 'grid-cols-[minmax(0,1fr)_auto]' : 'grid-cols-[minmax(0,1fr)_120px_120px_minmax(0,1.4fr)]',
                  focusRingInset,
                )}
              >
                <span className="font-medium">{className(r.grade, r.section)}</span>
                {!phone && <span className="text-right">{formatWhole(r.billed)}</span>}
                <span className="text-right font-semibold">{formatWhole(r.out)}</span>
                {!phone && <span className="truncate text-[rgb(var(--text-secondary))]" data-clarity-mask="true">{r.late?.join(', ')}</span>}
              </button>
            ))}
          </div>
        )}
        {rows.length > CLASSES && (
          <p className={cn(SUB, 'mx-1 mt-2 mb-0 flex flex-wrap items-center gap-3')}>
            {c('showing', { shown: shown.length, total: rows.length })}
            {!everyClass && (
              <button type="button" className="min-h-11 font-semibold underline" onClick={() => setEveryClass(true)}>
                {c('showAll')}
              </button>
            )}
          </p>
        )}
      </section>
    </>,
    actions,
  )
}
