/**
 * Student accounts (Wave 2, G6).
 *
 * Route: /finance/accounts. A band (owed now by how late, previous dues
 * apart; owed by grade; to-do flags), the chips Owes · Late · Previous dues ·
 * On an agreement · Nothing owed · All, search, grade and sort, a row per
 * child and a quick look. Every account, every open invoice and this year's
 * invoices are loaded and read here until the server filters, sorts and ages accounts
 * (edforge#1494, edforge#1495); the family view waits on edforge#1496.
 * The URL holds the state (validateAccountsSearch). Phones get PhoneAccounts:
 * server search and the students who owe, server-paged (#717 spec §5.2).
 */
import { carryName } from '@edforge/config/carried-name'
import { useMemo, useRef } from 'react'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { Download } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { InlineAlert, PillSelect, SearchPill, Tabs, buttonVariants, cn, useIsPhone } from '@edforge/ui'
import { owedSummary, useAcademicYears, useDashboardSummary, useFeeStructures, useSchoolAgreements, useSchoolOpenInvoices, useSchoolStudentAccounts, useYearInvoices } from '@edforge/finance-services'
import { useCurrency } from '@edforge/types/use-currency'
import { csvCell } from '@edforge/ui/csv'
import { useAppStore } from '../../../stores/app.store'
import { useFinanceSettings, useFinanceSettingsReady } from '../../../layouts/FinanceLayout'
import { useSchoolToday } from '../../../hooks/useSchoolToday'
import { ACCOUNT_CHIPS, calendarKind, dayLabel, withPageReset, type AccountsSearch, type PageSize } from '../../../lib/finance'
import { backendPending } from '../../../lib/backend-pending'
import { gradeLabelOf } from '../../../components/billing/generate-invoice/labels'
import { compareGrades } from '../../../components/billing/generate-invoice/selection'
import { collapseFees } from '../../../components/billing/generate-invoice/catalog'
import { AccountsBand } from '../../../components/billing/accounts-list/AccountsBand'
import { AccountsList } from '../../../components/billing/accounts-list/AccountsList'
import { AccountQuickLook } from '../../../components/billing/accounts-list/AccountQuickLook'
import { buildAccountRows, buildAccountsView, type AccountChip, type AccountFlag, type AccountRow } from '../../../components/billing/accounts-list/accounts-view'
import { PhoneAccounts } from '../../../components/billing/accounts-list/PhoneAccounts'
import { CHIP, CHIP_OFF, CHIP_SELECTED } from '../../../components/shared/chip-styles'

const ONCE = new Set(['one_time', 'annual'])

export default function StudentAccountsPage() {
  const isPhone = useIsPhone()
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? ''
  const search = useSearch({ strict: false }) as AccountsSearch
  return isPhone ? <PhoneAccounts key={schoolId} schoolId={schoolId} search={search} /> : <DesktopStudentAccounts />
}

function DesktopStudentAccounts() {
  const { t, i18n } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`accountsList.${key}`, o)
  const lang = i18n.language?.startsWith('ne') ? 'ne' : 'en'
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as AccountsSearch
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? ''
  const settings = useFinanceSettings()
  const settingsReady = useFinanceSettingsReady()
  const today = useSchoolToday()
  const calendar = calendarKind(settings.calendarSystem)
  const { format, formatCompact } = useCurrency(settings, { platformLanguage: i18n.language })
  const gradeLabel = (g: string) => gradeLabelOf(g, t)

  const set = (patch: Partial<AccountsSearch>) =>
    void navigate({ to: '/accounts', search: (prev: Record<string, unknown>) => ({ ...prev, ...withPageReset(patch) }), replace: true })
  const listTop = useRef<HTMLDivElement>(null)

  const accountsQuery = useSchoolStudentAccounts(schoolId)
  const year = (useAcademicYears(schoolId).data ?? []).find((y) => y.isCurrent)
  // The year's summary, the read Finance and Today make (one cache entry): owed comes from the owed model (S3-08, L-1).
  const yearSummary = useDashboardSummary(schoolId, { academicYear: year?.name }, { enabled: !!year?.name })
  const owed = yearSummary.data ? owedSummary(yearSummary.data) : null
  const invoicesQuery = useYearInvoices(schoolId, year?.name)
  const openQuery = useSchoolOpenInvoices(schoolId)
  const agreements = useSchoolAgreements(schoolId).data?.items
  const structures = useFeeStructures(schoolId).data

  // Ages and Late read every open invoice; repeats and paid this year read this year's: no count shows until both are in.
  const ready = settingsReady && accountsQuery.isSuccess && openQuery.isSuccess && (invoicesQuery.isSuccess || !year)
  // Paisa only where there are any (57,388.87, not 57,389).
  const money = (n: number) => (ready ? format(n, { decimals: Math.round(n * 100) % 100 === 0 ? 0 : 2 }) : '—')
  const short = (n: number) => (ready ? formatCompact(n) : '—')

  const onAgreement = useMemo(
    () => new Set((agreements ?? []).filter((a) => a.status === 'active' && a.effectiveTo >= today && a.effectiveFrom <= today).flatMap((a) => a.studentIds)),
    [agreements, today],
  )
  const onceFees = useMemo(
    () => new Set(collapseFees((Array.isArray(structures) ? structures : []).filter((f) => f.isActive !== false), today).filter((r) => ONCE.has(r.fee.frequency)).flatMap((r) => r.copyIds)),
    [structures, today],
  )
  const rows = useMemo(
    () => buildAccountRows({ accounts: accountsQuery.data ?? [], openInvoices: openQuery.data ?? [], invoices: invoicesQuery.data ?? [], onAgreement, onceFees, today }),
    [accountsQuery.data, openQuery.data, invoicesQuery.data, onAgreement, onceFees, today],
  )
  const view = useMemo(
    () => buildAccountsView({ all: rows, search, gradeLabel, compareGrades }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- gradeLabel follows t
    [rows, search, t],
  )
  // Owed and its split are the owed model's, the same figures as Finance and Today; the counts of children are the rows'.
  const band = owed?.ok
    ? {
        ...view.band,
        owed: owed.owed,
        notDue: owed.notDue.amount,
        d1_30: owed.lateAges['1-30'].amount,
        d31_60: owed.lateAges['31-60'].amount,
        d60plus: owed.lateAges['60+'].amount,
        other: 0,
        previous: owed.previousDues?.amount ?? 0,
      }
    : view.band

  const selected = search.sel ? view.all.find((r) => r.account.studentId === search.sel) : undefined
  const chip: AccountChip = search.chip ?? 'owes'
  const searching = !!search.q?.trim()
  const filtered = searching || !!search.flag || !!search.grade || chip !== 'owes'
  const showing = searching
    ? k('showing.search')
    : search.flag ? k('showing.flag', { what: k(`todo.${search.flag}`) }) : k('showing.chip', { what: k(`chips.${chip}`).toLowerCase() })
  const focusRow = (id: string) => window.setTimeout(() => document.querySelector<HTMLElement>(`[data-row-id="${id}"]`)?.focus(), 0)

  const exportRows = () => {
    const head = ['Student', 'Grade', 'Owed', 'Late', 'Oldest days late', 'Previous dues', 'Paid this year', 'Last payment']
    const cells = view.rows.map((r) => [r.name, r.grade ?? '', r.owed, r.age.late, r.age.oldestDaysLate, r.previous, r.paidYear, r.account.lastPaymentDate ?? ''])
    const csv = [head, ...cells].map((row) => row.map(csvCell).join(',')).join('\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `student-accounts-${today}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  if (!schoolId) return <div className="p-6 text-center text-sm text-[rgb(var(--text-tertiary))]">{t('studentAccount.selectSchool')}</div>
  if (accountsQuery.isError || invoicesQuery.isError || openQuery.isError) {
    return (
      <div className="p-6">
        <h1 className="sr-only">{k('title')}</h1>
        <InlineAlert variant="danger">
          <span className="flex flex-wrap items-center gap-3">
            {k('empty.error')}
            <button type="button" className="font-semibold underline" onClick={() => { void accountsQuery.refetch(); void invoicesQuery.refetch(); void openQuery.refetch() }}>{k('empty.retry')}</button>
          </span>
        </InlineAlert>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-5 p-6">
      <h1 className="sr-only">{k('title')}</h1>
      <AccountsBand
        view={{ ...view, band }}
        search={search}
        todayLabel={dayLabel(today, calendar, lang)}
        money={money}
        short={short}
        gradeLabel={gradeLabel}
        loading={!ready}
        owedMissing={owed && !owed.ok ? t(`overviewPage.owedModel.${owed.reason}`) : !owed && year ? '' : undefined}
        onFlag={(flag: AccountFlag) => set({ flag: search.flag === flag ? undefined : flag, q: undefined, sel: undefined })}
        onGrade={(grade) => set({ grade: search.grade === grade ? undefined : grade, sel: undefined })}
        actions={
          <span className="flex gap-2">
            <button type="button" onClick={exportRows} disabled={!ready} className={buttonVariants({ variant: 'outline' })}>
              <Download className="h-4 w-4" aria-hidden="true" />
              {k('export')}
            </button>
            <Link to="/payments/record" className={buttonVariants()}>{k('pay')}</Link>
          </span>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <SearchPill className="w-80" value={search.q ?? ''} onChange={(q) => set({ q: q || undefined, sel: undefined, flag: undefined })} placeholder={k('toolbar.search')} />
        <PillSelect
          label={k('toolbar.grade')}
          value={search.grade ?? ''}
          active={!!search.grade}
          options={[{ value: '', label: k('toolbar.anyGrade') }, ...view.grades.map((g) => ({ value: g, label: gradeLabel(g) }))]}
          onChange={(v) => set({ grade: v || undefined })}
        />
        <PillSelect
          label={k('toolbar.sort')}
          value={search.sort ?? ''}
          options={[
            { value: '', label: k('toolbar.sortOwed') },
            { value: 'late', label: k('toolbar.sortLate') },
            { value: 'name', label: k('toolbar.sortName') },
            { value: 'last', label: k('toolbar.sortLast') },
          ]}
          onChange={(v) => set({ sort: (v || undefined) as AccountsSearch['sort'] })}
        />
        <span className="flex-1" />
        <Tabs
          variant="segmented"
          aria-label={k('toolbar.view')}
          value="children"
          onChange={(v) => { if (v === 'families') backendPending(k('toolbar.families'), ['GET /finance/schools/:s/families/accounts · accounts by family in one call (edforge#1496)'], { everyClick: true }) }}
          tabs={[{ id: 'children', label: k('toolbar.children') }, { id: 'families', label: k('toolbar.families') }]}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label={k('chips.label')} className="flex flex-wrap gap-2">
          {ACCOUNT_CHIPS.map((c) => {
            const on = !searching && !search.flag && chip === c
            return (
              <button key={c} type="button" aria-pressed={on} className={cn(CHIP, on ? CHIP_SELECTED : CHIP_OFF)} onClick={() => set({ chip: c === 'owes' ? undefined : c, flag: undefined, q: undefined, sel: undefined })}>
                {k(`chips.${c}`)} <b className="font-semibold tabular-nums opacity-80">{ready ? view.chips[c] : '—'}</b>
              </button>
            )
          })}
        </div>
        <span className="text-xs text-[rgb(var(--text-tertiary))]">{showing}</span>
      </div>

      {!ready ? (
        <p role="status" className="px-1 text-sm text-[rgb(var(--text-secondary))]">{k('empty.loading')}</p>
      ) : (
        <div ref={listTop} className={cn('scroll-mt-4', selected && 'grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_380px]')}>
          <AccountsList
            rows={view.rows}
            compact={!!selected}
            calendar={calendar}
            lang={lang}
            money={money}
            gradeLabel={gradeLabel}
            selectedId={search.sel}
            onOpen={(r: AccountRow) => set({ sel: r.account.studentId })}
            page={search.page}
            size={search.size ?? 50}
            onPage={(page) => {
              set({ page: page > 1 ? page : undefined, sel: search.sel })
              listTop.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
            }}
            onSize={(size) => set({ size: size === 50 ? undefined : (size as PageSize) })}
            emptyText={view.all.length === 0 ? k('empty.none') : k('empty.filtered')}
            onClear={filtered ? () => set({ q: undefined, flag: undefined, grade: undefined, chip: 'all' }) : undefined}
          />
          {selected && (
            <div className="xl:sticky xl:top-4">
              <AccountQuickLook
                key={selected.account.studentId}
                row={selected}
                schoolId={schoolId}
                today={today}
                calendar={calendar}
                lang={lang}
                money={money}
                gradeLabel={gradeLabel}
                onClose={() => set({ sel: undefined })}
                returnFocus={() => focusRow(selected.account.studentId)}
                onPay={() => void navigate({ to: '/payments/record', search: { studentId: selected.account.studentId }, state: carryName(selected.name) })}
                onOpen={() => void navigate({ to: '/accounts/$studentId', params: { studentId: selected.account.studentId } })}
              />
            </div>
          )}
        </div>
      )}
    </div>
  )
}
