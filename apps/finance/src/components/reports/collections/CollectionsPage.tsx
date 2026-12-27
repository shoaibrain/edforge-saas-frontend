/**
 * Collections: is this year's money coming in, and which classes are behind?
 * What is still out by the month billed, how the money came in, and the classes
 * with the most still out. A read that fails says so; no figure stands in for it.
 */
import { useState, type ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { ChartColumn, Check, Download, FileClock, Printer } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { useFinanceFlag } from '@edforge/abac'
import { isoDateInTimeZone } from '@edforge/date-utils'
import { Button, cn, EmptyState, focusRing, focusRingInset, InlineAlert, MoreMenu, OfflineBanner, PageSchoolLine, PillSelect, Skeleton, useIsPhone, useMediaQuery, useOnlineStatus, usePageActions } from '@edforge/ui'
import { useAcademicYears, useDashboardSummary, useGradingPeriods } from '@edforge/finance-services'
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
const CARD_TITLE = 'm-0 text-lg leading-6.5 font-semibold text-[rgb(var(--text-primary))]'
const TOUCH = '(hover: none) and (pointer: coarse)'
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

/** A phone or tablet has Export and Print in its top bar. */
function TopBarActions({ actions }: { actions: Parameters<typeof usePageActions>[0] }) {
  usePageActions(actions)
  return null
}

/** A server that splits classes by section and fee can narrow the table to one. */
function canNarrow(s: CollectionsSummary | undefined): boolean {
  return !!s?.notDueByFee && !!s.bySection && (s.byFeeType?.length ?? 0) > 1
}

/** The server names a term `termId`; older payloads carried `periodId`. */
const idOf = (p: { termId?: string; periodId?: string; name: string }) => p.termId ?? p.periodId ?? p.name

export function CollectionsPage() {
  const { t, i18n } = useTranslation('payments')
  const c = (key: string, o?: Record<string, unknown>) => t(`collectionsPage.${key}`, o)
  const phone = useIsPhone()
  const touch = useMediaQuery(TOUCH)
  const online = useOnlineStatus()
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
  // null until the person chooses: the page then shows tuition, where the server can narrow to it.
  const [chosenFee, setFeeType] = useState<string | null>(null)
  const [everyClass, setEveryClass] = useState(false)
  // null until the person chooses: the drawn table opens on the term the school is in.
  const [chosenTerm, setTermId] = useState<string | null>(null)
  const schoolName = useSchoolName(schoolId)
  const base = { academicYear: year?.name, ...(contract && year ? { academicYearId: year.yearId } : {}) }
  const all = useDashboardSummary(schoolId, base, { enabled: !!year })
  const periods = useGradingPeriods(schoolId, year?.yearId)
  const today = isoDateInTimeZone(settings.timezone, new Date())
  const terms = (periods.data ?? []).filter((p) => p.startDate.slice(0, 10) <= today)
  const current = terms.length > 1 ? terms.find((p) => today <= p.endDate.slice(0, 10)) : undefined
  // A phone has no filters, so a choice made at a wider width doesn't narrow it.
  const term = phone ? undefined : chosenTerm === null ? (canNarrow(all.data as CollectionsSummary | undefined) ? current : undefined) : terms.find((p) => idOf(p) === chosenTerm)
  const chosenId = term && idOf(term)
  const range = term ? { from: term.startDate.slice(0, 10), to: term.endDate.slice(0, 10) } : {}
  const preset = chosenFee === null && !phone && canNarrow(all.data as CollectionsSummary | undefined) ? 'tuition' : ''
  const wanted = phone ? '' : (chosenFee ?? preset)
  // The fee and term filters narrow only the class table; the rest of the page stays on the whole year.
  const narrowed = useDashboardSummary(schoolId, { ...base, ...range, ...(wanted ? { feeType: wanted } : {}) } as typeof base, { enabled: !!year && (!!wanted || !!term) })
  // The preset is dropped, not reported, when its answer is not narrowed to it.
  const echoed = (narrowed.data as CollectionsSummary | undefined)?.bySectionFeeType === preset
  const feeType = phone ? '' : chosenFee ?? (preset && (echoed || (!narrowed.data && !narrowed.isError)) ? preset : '')
  const narrowing = !!feeType || !!term

  const [auditOpen, setAuditOpen] = useState(false)
  // Export audit sits in the new Finance overview's place for the people who had it: a computer or tablet.
  const audit = { label: c('exportAudit'), icon: <FileClock className="h-4 w-4" aria-hidden="true" />, onSelect: () => setAuditOpen(true), disabled: !online }
  // It doesn't wait for the report: with no figures to export, the menu holds the audit alone.
  const auditOnly = schoolId && !phone ? <MoreMenu label={c('export')} text={c('export')} items={[audit]} /> : undefined

  // Nothing billed this year: on touch the drawing has no year choice or read time, only the way back a year.
  const bare = !!year?.isCurrent && !!all.data && !all.isError && totals(all.data as CollectionsSummary).billed <= 0
  const yearChoice = years.length > 0 && year && (
    <PillSelect
      label={c('year')}
      hideLabel
      onPage
      value={year.yearId}
      onChange={(v) => {
        setYearId(v ?? '')
        setFeeType(null)
        setTermId(null)
        setEveryClass(false)
      }}
      options={years.map((y) => ({ value: y.yearId, label: y.isCurrent ? c('thisYear') : label(y) }))}
    />
  )
  const shownMonths = all.data ? monthsOut(all.data as CollectionsSummary) : null
  const monthLong = (start: string) => monthName(monthOf(start, kind), kind, lang)
  const subLine =
    year &&
    (shownMonths && shownMonths.length > 1
      ? c('subMonths', { year: label(year), from: monthLong(shownMonths[0]!.startDate), to: monthLong(shownMonths[shownMonths.length - 1]!.startDate) })
      : c('sub', { year: label(year) }))
  const asOfTime = all.dataUpdatedAt
    ? new Intl.DateTimeFormat(lang === 'ne' ? 'ne-NP' : 'en-US', { hour: 'numeric', minute: '2-digit', timeZone: settings.timezone || undefined }).format(all.dataUpdatedAt)
    : ''
  const title = (actions?: ReactNode, menu?: ReactNode) => (
    <header className={cn('flex flex-wrap items-start justify-between gap-3', phone ? 'mb-3' : 'pt-2 pb-5 touch:pt-0 touch:pb-3.5')}>
      <div className="min-w-0 flex-1">
        <h1 className={/* allow-arbitrary-spacing: the page title, kit .f-lt and .f-hd h1 (30/36) */ 'ef-display m-0 text-[30px] leading-9 tracking-[-0.01em] touch:mt-1 touch:tracking-[-0.02em]'}>{c('title')}</h1>
        {/* The sidebar names the school on a computer; a phone or tablet names it here, when there is more than one. */}
        <PageSchoolLine className={phone ? undefined : 'hidden touch:flex'} />
        {subLine && <p className={cn(SUB, 'm-0 mt-0.5 touch:text-phone-subhead')}>{subLine}</p>}
        {!!all.dataUpdatedAt && !bare && <p className={cn(SUB, 'm-0 tabular-nums touch:text-phone-footnote touch:leading-4.5')}>{c('asOf', { date: asOfTime })}</p>}
      </div>
      {phone ? (
        /* A phone saves the report in one tap, beside the year. It has no Print. */
        <div className="flex w-full flex-wrap items-center gap-2">
          {!bare && yearChoice}
          {actions}
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2 touch:hidden">
            {yearChoice}
            {actions}
          </div>
          {/* A tablet keeps the year in the page with the Export menu beside it; Print is in its top bar. */}
          {touch && (
            <div className="flex flex-wrap items-center gap-2">
              {years.length > 1 && !bare && yearChoice}
              {menu}
            </div>
          )}
        </>
      )}
    </header>
  )
  const page = (body: ReactNode, actions?: ReactNode, menu: ReactNode = auditOnly) => (
    <div className="px-4 pb-6 md:px-8">
      {title(actions ?? auditOnly, menu)}
      {body}
      {auditOpen && <AuditExportDialog schoolId={schoolId} settings={settings} today={today} onClose={() => setAuditOpen(false)} />}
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
  if (billed <= 0) {
    const earlier = year?.isCurrent ? years[years.findIndex((y) => y.yearId === year.yearId) + 1] : undefined
    return page(
      <EmptyState
        icon={<ChartColumn />}
        title={c('empty')}
        description={c('emptyBody')}
        action={
          earlier && (
            <Button variant="plain" onClick={() => setYearId(earlier.yearId)}>
              {c('seeEarlier')}
            </Button>
          )
        }
      />,
    )
  }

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
  const most = methods?.[0] && methods[0].pct > 50 ? methods[0].method : null
  // The currency's everyday name, "dollars" or "rupees".
  const unit = new Intl.NumberFormat(lang === 'ne' ? 'ne-NP' : 'en-US', { style: 'currency', currency: settings.currency, currencyDisplay: 'name' })
    .formatToParts(100)
    .find((p) => p.type === 'currency')
    ?.value.split(' ')
    .pop()
  const howLine = [most ? c(`mostly.${most}`) : '', cash ? c('cashShare', { pct: cash.pct, unit }) : ''].filter(Boolean).join(' ')

  // The server says which fee it narrowed to; a table it did not narrow is never shown under a fee's name.
  const table = narrowing ? (narrowed.data as CollectionsSummary | undefined) : summary
  const tableReady = !feeType || table?.bySectionFeeType === feeType
  const tablePartial = narrowing && !!table?.truncated
  const rows = table && tableReady && !tablePartial ? classRows(table) : []
  const canFilter = canNarrow(summary)
  const shown = everyClass ? rows : rows.slice(0, CLASSES)
  const open = (grade: string) => void navigate({ to: '/accounts', search: { grade } })
  const className = (grade: string, section: string | null) => [gradeLabelOf(grade, t), section].filter(Boolean).join(' ')
  const feeName = (type: string) => t(`feesPage.groups.${type}`, { defaultValue: type })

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
    [[schoolName], [c('title'), subLine || ''], [c('asOf', { date: dayLabel(today, kind, lang) })], [lead], ...notes.map((n) => [n])],
    [[c('billed'), formatWhole(billed)], [c('out'), formatWhole(out)]],
    months ? [[c('file.month'), c('out'), c('file.bills'), c('file.days')], ...columns.map((m) => [m.name, m.out > 0 ? formatWhole(m.out) : c('paidInFull'), m.out > 0 ? m.bills || '' : '', m.out > 0 ? m.daysLate || '' : ''])] : [],
    methods ? [[c('how'), c('file.amount'), '%'], ...methods.map((m) => [c(`methods.${m.method}`), formatWhole(m.amount), `${m.pct}%`])] : [],
    shown.length > 0
      ? [
          [[c('classes'), feeType ? feeName(feeType) : '', term?.name ?? ''].filter(Boolean).join(' · ')],
          [c('class'), c('billed'), c('out'), c('who')],
          ...shown.map((r) => [className(r.grade, r.section), formatWhole(r.billed), formatWhole(r.out), r.late?.join(', ') ?? '']),
          ...(rows.length > shown.length ? [[c('showing', { shown: shown.length, total: rows.length })]] : []),
        ]
      : [],
  ]
  const download = () => downloadCsv(collectionsCsv(blocks), `collections-${isoDateInTimeZone(settings.timezone, new Date())}.csv`)
  // A fee still being read, or one that failed, must not go on paper as if it were the whole table.
  const settled = !narrowing || (!!narrowed.data && !narrowed.isError && !tablePartial)
  const barActions = phone ? [] : [
    ...(touch ? [] : [{ label: c('export'), icon: Download, kind: 'circle' as const, onPress: download, enabled: settled && online }]),
    { label: c('print'), icon: Printer, kind: 'circle' as const, onPress: () => window.print(), enabled: settled && online },
  ]
  const exportMenu = (
    <MoreMenu
      label={c('export')}
      text={c('export')}
      items={[
        { label: c('exportReport'), icon: <Download className="h-4 w-4" aria-hidden="true" />, onSelect: download, disabled: !settled || !online, disabledReason: settled ? undefined : c('exportWaits') },
        audit,
      ]}
    />
  )
  const actions = (
    <div className="flex gap-2">
      {phone ? (
        <Button variant="plain" className="leading-5.5" onClick={download} disabled={!settled || !online}>
          <Download aria-hidden="true" className="mr-1.5 h-4 w-4" />
          {c('export')}
        </Button>
      ) : (
        <>
          {exportMenu}
          <Button variant="plain" className="leading-5.5" onClick={() => window.print()} disabled={!settled || !online}>
            <Printer aria-hidden="true" className="mr-1.5 h-4 w-4" />
            {c('print')}
          </Button>
        </>
      )}
    </div>
  )

  const filters = (canFilter || terms.length > 1) && (
    <div className="mt-1 mb-6 flex flex-wrap items-center gap-2">
      {canFilter && (
        <PillSelect
          label={c('fee')}
          onPage
          value={feeType || 'every'}
          onChange={(v) => setFeeType(!v || v === 'every' ? '' : v)}
          options={[{ value: 'every', label: c('everyFee') }, ...summary.byFeeType.map((f) => ({ value: f.feeType, label: feeName(f.feeType) }))]}
        />
      )}
      {terms.length > 1 &&
        [...terms].reverse().map((p) => (
          <button
            key={idOf(p)}
            type="button"
            aria-pressed={idOf(p) === chosenId}
            onClick={() => {
              setTermId(idOf(p) === chosenId ? '' : idOf(p))
              setEveryClass(false)
            }}
            className={cn('h-8 touch:h-11 rounded-full px-3 text-sm/5.5 font-medium', idOf(p) === chosenId ? 'bg-tint-soft text-tint-ink' : 'text-text-secondary', focusRing)}
          >
            {p.name}
          </button>
        ))}
    </div>
  )
  const more = rows.length > CLASSES && (
    <p className={cn(SUB, 'mx-1 mt-2 mb-0 flex flex-wrap items-center gap-3')}>
      {c('showing', { shown: shown.length, total: rows.length })}
      {!everyClass && (
        <button type="button" className="min-h-11 font-semibold underline" onClick={() => setEveryClass(true)}>
          {c('showAll')}
        </button>
      )}
    </p>
  )
  const th = 'first:rounded-tl-xl last:rounded-tr-xl border-b border-[rgb(var(--separator))] px-4 py-2 text-left text-phone-footnote leading-4.5 font-semibold text-[rgb(var(--text-secondary))]'
  const td = 'border-t border-[rgb(var(--separator))] px-4 py-0 first:font-medium'
  const tableBody = narrowing && narrowed.isError ? (
    <InlineAlert variant="danger">{c('failed')}</InlineAlert>
  ) : narrowing && !narrowed.data ? (
    <Skeleton className="h-40 w-full" />
  ) : tablePartial ? (
    <InlineAlert variant="warning">{c('partial')}</InlineAlert>
  ) : !tableReady ? (
    <p className={SUB}>{c('feeUnavailable')}</p>
  ) : rows.length === 0 ? (
    <p className={SUB}>{c('noClasses')}</p>
  ) : phone ? (
    <>
      {shown.map((r) => (
        <button
          key={r.key}
          type="button"
          data-row-id={r.key}
          onClick={() => open(r.grade)}
          className={cn('ef-press grid min-h-11 w-full grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-4 border-t border-[rgb(var(--separator))] text-left text-sm/5.5 tabular-nums first:border-t-0', focusRingInset)}
        >
          <span>{className(r.grade, r.section)}</span>
          <b className="text-right font-semibold">{formatWhole(r.out)}</b>
          <span className="text-[rgb(var(--text-secondary))]">{r.late ? c('lateStudents', { count: r.late.length }) : ''}</span>
        </button>
      ))}
    </>
  ) : (
    <>
      <table className="w-full table-fixed border-separate border-spacing-0 overflow-hidden rounded-xl bg-[rgb(var(--background-secondary))] text-sm/5 tabular-nums">
          <colgroup>
            <col className="w-[21%]" />
            <col className="w-[17%]" />
            <col className="w-[16.5%]" />
            <col />
          </colgroup>
          <thead>
            <tr>
              <th scope="col" className={th}>{c('class')}</th>
              <th scope="col" className={cn(th, 'text-right')}>{c('billed')}</th>
              <th scope="col" className={cn(th, 'text-right')}>{c('out')}</th>
              <th scope="col" className={th}>{rows[0]!.late ? c('who') : ''}</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr
                key={r.key}
                data-row-id={r.key}
                tabIndex={0}
                className={cn('ef-press h-9 cursor-pointer', focusRingInset)}
                onClick={() => open(r.grade)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') open(r.grade)
                }}
              >
                <td className={td}>{className(r.grade, r.section)}</td>
                <td className={cn(td, 'text-right')}>{formatWhole(r.billed)}</td>
                <td className={cn(td, 'text-right font-semibold')}>{formatWhole(r.out)}</td>
                <td className={cn(td, 'truncate text-[rgb(var(--text-secondary))]')} data-clarity-mask="true">{r.late?.join(', ')}</td>
              </tr>
            ))}
          </tbody>
      </table>
      {more}
    </>
  )

  return page(
    <>
      {settled && <PrintSheet blocks={blocks} />}
      <TopBarActions actions={barActions} />
      {!!all.dataUpdatedAt && <OfflineBanner className="mb-5" message={c('offlineSince', { time: asOfTime })} />}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-5">
        <section className={CARD} aria-label={c('chart')}>
          <p className="m-0 text-lg leading-6.5 font-medium text-[rgb(var(--text-primary))]">
            {lead.includes(', ') ? (
              <>
                <b className="font-semibold">{lead.slice(0, lead.indexOf(', ') + 1)}</b>
                {lead.slice(lead.indexOf(', ') + 1)}
              </>
            ) : (
              lead
            )}
          </p>
          <p className="mt-1.5 mb-7 text-phone-footnote leading-5.5 touch:leading-4.5 text-[rgb(var(--text-secondary))]">{notes.join(' ')}</p>
          {months ? (
            /* A school with many months still out has more bars than a phone is wide: the chart scrolls, no amount is cut. */
            <ul data-scrolls="" className="m-0 flex list-none items-end gap-2 overflow-x-auto p-0 md:gap-3.5">
              {columns.map((m) => (
                <li key={m.month} className="flex min-w-fit flex-1 flex-col items-center gap-1.5 text-center text-xs/5.5">
                  <span className="font-semibold tabular-nums">{m.out > 0 ? formatWhole(m.out) : ''}</span>
                  {m.out > 0 ? (
                    <span aria-hidden="true" className="w-full max-w-14 rounded-md rounded-b-sm shadow-[0_-2px_0_rgb(var(--background-secondary))] bg-[rgb(var(--text-secondary))]" style={{ height: Math.max(6, Math.round((m.out / max) * 104)) }} />
                  ) : (
                    <span aria-hidden="true" className="flex h-7 w-full max-w-14 items-center justify-center border-b border-dashed border-[rgb(var(--separator))] text-[rgb(var(--text-tertiary))]">
                      <Check className="h-4.5 w-4.5" />
                    </span>
                  )}
                  <span className="text-[rgb(var(--text-secondary))]">{m.name}</span>
                  <span className="leading-3.5 text-[rgb(var(--text-tertiary))]">{m.out <= 0 ? c('paidInFull') : m.bills ? c('lateBills', { count: m.bills }) : ''}</span>
                  <span className="leading-3.5 text-[rgb(var(--text-secondary))]">{m.out > 0 && m.daysLate ? c('daysLate', { count: m.daysLate }) : ''}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className={cn(SUB, 'm-0')}>{c('noMonths')}</p>
          )}
        </section>

        <section className={CARD} aria-labelledby="how-title">
          <h3 id="how-title" className={CARD_TITLE}>{c('how')}</h3>
          {methods ? (
            <>
              {howLine && <p className="mt-0 mb-2 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{howLine}</p>}
              <ul className="m-0 list-none p-0">
                {methods.map((m) => (
                  <li key={m.method} className="flex items-baseline justify-between gap-3 border-t border-[rgb(var(--separator))] py-2 text-sm/5.5 first:border-t-0">
                    <span>{c(`methods.${m.method}`)}</span>
                    <span className="flex gap-4 tabular-nums">
                      <b className="font-semibold">{formatWhole(m.amount)}</b>
                      <span className="w-10 text-right text-[rgb(var(--text-secondary))]">{m.pct}%</span>
                    </span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className={cn(SUB, 'mt-2 mb-0')}>{c('noMoney')}</p>
          )}
        </section>
      </div>

      {phone ? (
        <section className={cn(CARD, 'mt-4')} aria-labelledby="classes-title">
          <div className="mb-1 flex items-baseline justify-between gap-3">
            <h3 id="classes-title" className={CARD_TITLE}>{c('classes')}</h3>
            {rows.length > CLASSES && !everyClass && (
              <button type="button" className={cn('min-h-11 shrink-0 text-sm font-medium text-tint', focusRing)} onClick={() => setEveryClass(true)}>
                {c('all', { count: rows.length })}
              </button>
            )}
          </div>
          {tableBody}
        </section>
      ) : (
        <section className="mt-6" aria-labelledby="classes-title">
          <h2 id="classes-title" className="ef-display m-0 mb-3 text-lg leading-6.5 font-semibold tracking-normal">{c('classes')}</h2>
          {filters}
          {tableBody}
        </section>
      )}
    </>,
    actions,
    exportMenu,
  )
}
