/**
 * Student accounts (Wave 2, G6).
 *
 * Route: /finance/accounts. A band (owed now by how late, previous dues
 * apart, from the owed model), the chips Owes · All, search, grade, a row per
 * child and a quick look. Reads (S4-07): the account list, one server page at
 * a time (who owes, everyone, or a server search over every account), the
 * accounts summary (how many owe, of how many) and the year's dashboard
 * summary (owed, the read Finance and Today make). No invoice, agreement or
 * fee structure is read for the list; a quick look reads its child's open
 * invoices when it opens. The list and the summary cover enrolled students
 * unless Status says any (`enrollment=active`, B-5). Grade narrows the pages loaded so far until the
 * list API filters by grade (edforge#1611); the family view waits on
 * edforge#1496. The URL holds the state (validateAccountsSearch). Phones get
 * PhoneAccounts (#717 spec §5.2).
 */
import { carryName } from '@edforge/config/carried-name'
import { useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { Download, GraduationCap } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { useCanMoney } from '../../../lib/money/useCanMoney'
import { Button, InlineAlert, ListToolbar, PageActions, PageHero, PillSelect, Tabs, buttonVariants, cn, useIsPhone } from '@edforge/ui'
import { useFinanceFlag, usePermission } from '@edforge/abac'
import { appLinkClick, navigateApp } from '@edforge/config/school-context-channel'
import { owedSummary, useAccountFamilies, useAcademicYears, useCreateCollectionNote, useDashboardSummary, useStudentAccountSummary, useStudentAccountsInfinite } from '@edforge/finance-services'
import { useCurrency } from '@edforge/types/use-currency'
import { csvCell } from '@edforge/ui/csv'
import { useAppStore } from '../../../stores/app.store'
import { useFinanceSettings, useFinanceSettingsReady } from '../../../layouts/FinanceLayout'
import { useSchoolToday } from '../../../hooks/useSchoolToday'
import { useLocalNumbers } from '../../../hooks/useLocalNumbers'
import { calendarKind, dayLabel, withPageReset, type AccountsSearch } from '../../../lib/finance'
import { backendPending } from '../../../lib/backend-pending'
import { gradeLabelOf } from '../../../components/billing/generate-invoice/labels'
import { compareGrades } from '../../../components/billing/generate-invoice/selection'
import { AccountFamiliesList } from '../../../components/billing/accounts-list/AccountFamiliesList'
import { AccountsBand } from '../../../components/billing/accounts-list/AccountsBand'
import { AccountsList } from '../../../components/billing/accounts-list/AccountsList'
import { accountColumns, accountsListSpec } from '../../../components/billing/accounts-list/accounts-list-spec'
import { AccountQuickLook } from '../../../components/billing/accounts-list/AccountQuickLook'
import { DESKTOP_ACCOUNT_CHIPS, FOLLOW_UP_CHIPS, accountChipOf, accountListParams, loadedAccountsView, type AccountRow } from '../../../components/billing/accounts-list/accounts-view'
import { PromiseDialog } from '../../../components/billing/follow-up/PromiseDialog'
import { RemindDialog } from '../../../components/billing/follow-up/RemindDialog'
import { PhoneAccounts } from '../../../components/billing/accounts-list/PhoneAccounts'
import { CHIP, CHIP_OFF, CHIP_SELECTED } from '../../../components/shared/chip-styles'

const MIN_SEARCH = 2
const PAGE = 50
/** The student list is Academics'; not every role that opens accounts has it in its sidebar. */
const STUDENTS_HREF = '/academics/students'

export default function StudentAccountsPage() {
  const isPhone = useIsPhone()
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? ''
  const search = useSearch({ strict: false }) as AccountsSearch
  return isPhone ? <PhoneAccounts key={schoolId} schoolId={schoolId} search={search} /> : <DesktopStudentAccounts />
}

function DesktopStudentAccounts() {
  const { t, i18n } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`accountsList.${key}`, o)
  const { num } = useLocalNumbers()
  const lang = i18n.language?.startsWith('ne') ? 'ne' : 'en'
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as AccountsSearch
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? ''
  const canViewStudents = usePermission('view', 'students', schoolId)
  const can = useCanMoney(schoolId)
  const settings = useFinanceSettings()
  const settingsReady = useFinanceSettingsReady()
  const today = useSchoolToday()
  const calendar = calendarKind(settings.calendarSystem)
  const { format, formatCompact } = useCurrency(settings, { platformLanguage: i18n.language })
  const gradeLabel = (g: string) => gradeLabelOf(g, t)

  const set = (patch: Partial<AccountsSearch>) =>
    void navigate({ to: '/accounts', search: (prev: Record<string, unknown>) => ({ ...prev, ...withPageReset(patch) }), replace: true })
  const listTop = useRef<HTMLDivElement>(null)

  const query = search.q?.trim() ?? ''
  const searching = query.length >= MIN_SEARCH
  const contract = useFinanceFlag('finS6Contracts')
  const chip = accountChipOf(search, contract)
  // The list as the server filters it, one page at a time: the same reads (and cache) as the phone's.
  const enrolledOnly = search.status !== 'all'
  const byFamily = contract && search.group === 'family'
  const list = useStudentAccountsInfinite(schoolId, accountListParams(search, chip, searching ? query : null, contract))
  const families = useAccountFamilies(schoolId, { enabled: byFamily })
  // The summary in the same scope, so "by 64 of 272 children" counts enrolled children by default (B-5).
  const summary = useStudentAccountSummary(schoolId, enrolledOnly ? { enrollment: 'active' } : undefined).data
  const year = (useAcademicYears(schoolId).data ?? []).find((y) => y.isCurrent)
  // The year's summary, the read Finance and Today make (one cache entry): owed comes from the owed model (S3-08, L-1).
  const yearSummary = useDashboardSummary(schoolId, { academicYear: year?.name }, { enabled: !!year?.name })
  const owed = yearSummary.data ? owedSummary(yearSummary.data) : null
  const accounts = summary && !summary.truncated ? { owing: summary.accountsWithBalance, total: summary.totalAccounts } : null

  const ready = settingsReady && !list.isLoading
  // Paisa only where there are any (57,388.87, not 57,389).
  const money = (n: number) => (settingsReady ? format(n, { decimals: Math.round(n * 100) % 100 === 0 ? 0 : 2 }) : '—')
  const short = (n: number) => (settingsReady ? formatCompact(n) : '—')

  // Late (R4B-5): the server's ranking of who is late, with who to call; its order is kept.
  const ranked = chip === 'late' && !searching
  const view = useMemo(() => loadedAccountsView(list.items, search.grade, compareGrades, { ranked }), [list.items, search.grade, ranked])
  // Chip counts are the summary's, never the pages loaded; the summary does not count Late, so Late shows none.
  const chipCount = (c: (typeof DESKTOP_ACCOUNT_CHIPS)[number]) => (c === 'late' ? null : accounts ? (c === 'owes' ? accounts.owing : accounts.total) : null)
  const total = searching ? null : chipCount(chip)
  const selected = search.sel ? view.rows.find((r) => r.account.studentId === search.sel) : undefined
  const filtered = searching || !!search.grade || !!search.show || chip !== 'owes' || !enrolledOnly
  // Grade narrows the loaded pages only: say so while there are more to load.
  const gradeOnLoaded = !contract && !!search.grade && list.hasMore
  const showing = searching ? k('showing.search') : chip === 'owes' ? k('showing.owes') : k('showing.chip', { what: k(`chips.${chip}`).toLowerCase() })
  const focusRow = (id: string) => window.setTimeout(() => document.querySelector<HTMLElement>(`[data-row-id="${id}"]`)?.focus(), 0)
  const emptyText = ranked && !search.grade ? k('empty.noneLate') : list.items.length === 0 && !filtered ? k('empty.none') : k('empty.filtered')
  // One declaration of the list (S8-05): the table's columns here, the card slots on a phone.
  // Follow up first (edforge#1875): rows carry the server's ranking; a server without it keeps the plain Late list.
  const followUpRows = contract && ranked && list.items.some((a) => a.followUp)
  const [remind, setRemind] = useState<AccountRow | null>(null)
  const [promise, setPromise] = useState<AccountRow | null>(null)
  const notes = useCreateCollectionNote(schoolId)
  const spec = accountsListSpec({ t, money, calendar, lang, gradeLabel, onOpen: (r: AccountRow) => set({ sel: r.account.studentId }), phoneLine: () => null, phoneBalance: () => null, empty: emptyText, ranked, followUp: followUpRows ? { onRemind: setRemind, onPromise: setPromise } : undefined })

  // Every row of the list, once every page is loaded: an export of a part would read as the whole.
  const exportRows = () => {
    const head = ['Student', 'Grade', 'Owed', 'Late', 'Previous dues', 'Last payment', ...(ranked ? ['Days late', 'Who to call', 'Phone'] : [])]
    const cells = view.rows.map((r) => [
      r.name,
      r.grade ?? '',
      r.owed,
      r.late ?? '',
      r.previous,
      r.account.lastPaymentDate ?? '',
      ...(ranked ? [r.daysLate ?? '', r.contact?.name ?? '', r.contact?.phone ?? ''] : []),
    ])
    const csv = [head, ...cells].map((row) => row.map(csvCell).join(',')).join('\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `student-accounts-${today}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const footer = (list.hasMore || total !== null) && (
    <>
      <span>{gradeOnLoaded ? k('phone.filteredLoadedNoTotal', { loaded: num(list.items.length) }) : total !== null ? k('footer.range', { from: num(view.rows.length ? 1 : 0), to: num(list.items.length), total: num(total) }) : null}</span>
      {list.hasMore && (
        <Button variant="secondary" size="sm" disabled={list.isFetchingNextPage} onClick={() => list.loadMore()}>
          {k('phone.loadMore', { count: PAGE, n: num(PAGE) })}
        </Button>
      )}
    </>
  )

  if (!schoolId) return <div className="p-6 text-center text-sm text-[rgb(var(--text-tertiary))]">{t('studentAccount.selectSchool')}</div>
  if (list.error && list.items.length === 0) {
    return (
      <div className="p-6">
        <PageHero variant="page" title={k('title')} />
        <InlineAlert variant="danger">
          <span className="flex flex-wrap items-center gap-3">
            {k('empty.error')}
            <button type="button" className="font-semibold underline" onClick={() => list.refetch()}>{k('empty.retry')}</button>
          </span>
        </InlineAlert>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-5 p-6">
      <PageHero
        variant="page"
        title={k('title')}
        description={k('today', { date: dayLabel(today, calendar, lang) })}
        menu={
          <PageActions
            secondary={[
              ...(canViewStudents
                ? [
                    {
                      label: k('students'),
                      icon: <GraduationCap className="h-4 w-4" aria-hidden="true" />,
                      onSelect: () => navigateApp(STUDENTS_HREF),
                      node: (
                        <a href={STUDENTS_HREF} onClick={appLinkClick(STUDENTS_HREF)} className={buttonVariants({ variant: 'outline' })}>
                          <GraduationCap className="h-4 w-4" aria-hidden="true" />
                          {k('students')}
                        </a>
                      ),
                    },
                  ]
                : []),
              {
                label: k('export'),
                icon: <Download className="h-4 w-4" aria-hidden="true" />,
                onSelect: exportRows,
                disabled: !ready || list.hasMore,
                node: (
                  <button type="button" onClick={exportRows} disabled={!ready || list.hasMore} className={buttonVariants({ variant: 'outline' })}>
                    <Download className="h-4 w-4" aria-hidden="true" />
                    {k('export')}
                  </button>
                ),
              },
            ]}
            primary={can('take-payment') ? <Link to="/payments/record" className={cn(buttonVariants(), 'max-lg:h-11')}>{k('pay')}</Link> : undefined}
          />
        }
      />
      <AccountsBand owed={owed} accounts={accounts} extras={contract && summary && !summary.truncated ? summary : null} money={money} short={short} loading={!settingsReady} />

      <ListToolbar
        layout="desktop"
        listName={k('title')}
        placeholder={k('toolbar.search')}
        search={search.q ?? ''}
        onSearch={(q) => set({ q: q || undefined, sel: undefined, flag: undefined })}
        debounceMs={0}
        minChars={1}
        chips={[]}
        onRemoveChip={() => undefined}
        controls={
          <>
            <PillSelect
              label={k('toolbar.status')}
              value={search.status ?? ''}
              active={!enrolledOnly}
              options={[{ value: '', label: k('toolbar.enrolled') }, { value: 'all', label: k('toolbar.anyStatus') }]}
              onChange={(v) => set({ status: v === 'all' ? 'all' : undefined, sel: undefined })}
            />
            {ranked && (
              <PillSelect
                label={k('toolbar.rank')}
                value={search.sort === 'owed' || (contract && search.sort === 'late') ? search.sort : ''}
                active={!!search.sort}
                options={[
                  ...(contract ? [{ value: '', label: t('followUp.title') }, { value: 'late', label: k('toolbar.rankDays') }] : [{ value: '', label: k('toolbar.rankDays') }]),
                  { value: 'owed', label: k('toolbar.rankAmount') },
                ]}
                onChange={(v) => set({ sort: v === 'owed' ? 'owed' : v === 'late' ? 'late' : undefined, sel: undefined })}
              />
            )}
            {contract && (
              <PillSelect
                label={k('toolbar.show')}
                value={search.show ?? ''}
                active={!!search.show}
                options={[
                  { value: '', label: k('toolbar.showAny') },
                  { value: 'over60', label: k('toolbar.showOver60') },
                  { value: 'previousDues', label: k('toolbar.showPreviousDues') },
                  { value: 'onAgreement', label: k('toolbar.showOnAgreement') },
                  { value: 'neverPaid', label: k('toolbar.showNeverPaid') },
                ]}
                onChange={(v) => set({ show: (v || undefined) as AccountsSearch['show'], sel: undefined })}
              />
            )}
            <PillSelect
              label={k('toolbar.grade')}
              value={search.grade ?? ''}
              active={!!search.grade}
              options={[{ value: '', label: k('toolbar.anyGrade') }, ...view.grades.map((g) => ({ value: g, label: gradeLabel(g) }))]}
              onChange={(v) => set({ grade: v || undefined })}
            />
          </>
        }
        end={
          <Tabs
            variant="segmented"
            aria-label={k('toolbar.view')}
            value={byFamily ? 'families' : 'children'}
            onChange={(v) => {
              if (contract) set({ group: v === 'families' ? 'family' : undefined, sel: undefined })
              else if (v === 'families') backendPending(k('toolbar.families'), ['GET /finance/schools/:s/families/accounts · accounts by family in one call (edforge#1496)'], { everyClick: true })
            }}
            tabs={[{ id: 'children', label: k('toolbar.children') }, { id: 'families', label: k('toolbar.families') }]}
          />
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label={k('chips.label')} className="flex flex-wrap gap-2">
          {(contract ? FOLLOW_UP_CHIPS : DESKTOP_ACCOUNT_CHIPS).map((c) => {
            const on = !searching && chip === c
            const count = chipCount(c)
            return (
              <button key={c} type="button" aria-pressed={on} className={cn(CHIP, on ? CHIP_SELECTED : CHIP_OFF)} onClick={() => set({ chip: c === 'owes' && !contract ? undefined : c, flag: undefined, q: undefined, sel: undefined })}>
                {contract && c === 'late' ? t('followUp.title') : k(`chips.${c}`)}
                {c !== 'late' && ' '}
                {c !== 'late' && <b className="font-semibold tabular-nums">{count !== null ? num(count) : '—'}</b>}
              </button>
            )
          })}
        </div>
        <span className="text-xs text-[rgb(var(--text-tertiary))]">{showing}</span>
      </div>

      {ranked && list.partial && (
        <InlineAlert variant="warning">
          <span className="flex flex-wrap items-center gap-3">
            {k('empty.latePartial')}
            <button type="button" className="font-semibold underline" onClick={() => list.refetch()}>{k('empty.retry')}</button>
          </span>
        </InlineAlert>
      )}
      {byFamily ? (
        <AccountFamiliesList
          families={families.items}
          loading={families.isLoading}
          hasMore={families.hasMore}
          loadingMore={families.isFetchingNextPage}
          partial={families.partial}
          money={money}
          gradeLabel={gradeLabel}
          onLoadMore={() => families.loadMore()}
        />
      ) : !ready ? (
        <p role="status" className="px-1 text-sm text-[rgb(var(--text-secondary))]">{k('empty.loading')}</p>
      ) : (
        <div ref={listTop} className={cn('scroll-mt-4', selected && 'grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_380px]')}>
          <AccountsList
            rows={view.rows}
            fields={accountColumns(spec, !!selected)}
            selectedId={search.sel}
            emptyText={emptyText}
            onClear={filtered ? () => set({ q: undefined, flag: undefined, grade: undefined, show: undefined, chip: 'all', status: undefined }) : undefined}
            footer={footer}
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
                onPay={!can('take-payment') ? undefined : () => void navigate({ to: '/payments/record', search: { studentId: selected.account.studentId }, state: carryName(selected.name) })}
                onOpen={() => void navigate({ to: '/accounts/$studentId', params: { studentId: selected.account.studentId } })}
              />
            </div>
          )}
        </div>
      )}
      {remind && (
        <RemindDialog
          studentName={remind.name}
          family={remind.account.familyName ?? remind.contact?.name ?? remind.name}
          amount={money(remind.owed)}
          oldestDue={remind.account.oldestDueDate ? dayLabel(remind.account.oldestDueDate, calendar, lang) : undefined}
          phone={remind.contact?.phone}
          brokenPromise={remind.account.followUp?.reasons.some((r) => r.code === 'PROMISE_BROKEN')}
          onSent={async (text) => {
            await notes.mutateAsync({ kind: 'notice', studentId: remind.account.studentId, channel: 'whatsapp', text })
          }}
          onClose={() => setRemind(null)}
        />
      )}
      {promise && (
        <PromiseDialog
          studentName={promise.name}
          owed={promise.owed}
          today={today}
          calendarSystem={settings.calendarSystem}
          money={money}
          onSave={async (v) => {
            await notes.mutateAsync({ kind: 'promise', studentId: promise.account.studentId, amount: v.amount, promisedDate: v.promisedDate, ...(v.text ? { text: v.text } : {}) })
            setPromise(null)
          }}
          onClose={() => setPromise(null)}
        />
      )}
    </div>
  )
}
