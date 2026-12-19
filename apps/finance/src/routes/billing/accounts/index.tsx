/**
 * Student accounts (F-4c) on the shared table (R-48), with a sheet per viewer
 * (DT-6): which families to call today, most days late first.
 *
 * Route: /finance/accounts. The accountant opens on 30+ days late with the
 * guardian's number as the call button; the principal, admin and vice
 * principal open on 60+ days late with the plan column. Ticking families
 * turns the toolbar into "Remind N guardians". A row opens the family's quick
 * look; on a phone it opens the account. Reads (S4-07): the account list one
 * server page at a time and the accounts summary (counts and the header).
 * The address holds the state (validateAccountsSearch).
 */
import { carryName } from '@edforge/config/carried-name'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { Download, Printer, Send } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import {
  Button,
  DataTable,
  EmptyState,
  FreshLine,
  InlineAlert,
  MobilePageFrame,
  OfflineBanner,
  PageHero,
  TableBeside,
  buttonVariants,
  listQueryKey,
  useIsPhone,
  useListSelection,
  useTableUrlState,
  type ListSearch,
  type SheetBulkAction,
} from '@edforge/ui'
import { useFinanceFlag, useIsSchoolLead } from '@edforge/abac'
import { useCreateCollectionNote, useDownloadStatementPdf, useStudentAccountSummary, useStudentAccountsInfinite } from '@edforge/finance-services'
import { useCurrency } from '@edforge/types/use-currency'
import { csvCell } from '@edforge/ui/csv'
import { useAppStore } from '../../../stores/app.store'
import { useFinanceSettings, useFinanceSettingsReady } from '../../../layouts/FinanceLayout'
import { useSchoolToday } from '../../../hooks/useSchoolToday'
import { useLocalNumbers } from '../../../hooks/useLocalNumbers'
import { calendarKind, dayLabel, type AccountsSearch } from '../../../lib/finance'
import { gradeLabelOf } from '../../../components/billing/generate-invoice/labels'
import { compareGrades } from '../../../components/billing/generate-invoice/selection'
import { accountsSheet } from '../../../components/billing/accounts-list/accounts-sheet'
import { AccountQuickLook } from '../../../components/billing/accounts-list/AccountQuickLook'
import { AccountsPaidUp } from '../../../components/billing/accounts-list/AccountsPaidUp'
import { accountRow, accountsParams, presetOf, presetOrder, promisedThisWeek, shortDay, type AccountRow, type AccountsPersona } from '../../../components/billing/accounts-list/accounts-view'
import { PromiseDialog } from '../../../components/billing/follow-up/PromiseDialog'
import { RemindDialog } from '../../../components/billing/follow-up/RemindDialog'

const MIN_SEARCH = 2

export default function StudentAccountsPage() {
  const { t, i18n } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`accountsTable.${key}`, o)
  const { num } = useLocalNumbers()
  const lang = i18n.language?.startsWith('ne') ? 'ne' : 'en'
  const phone = useIsPhone()
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as AccountsSearch
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? ''
  const settings = useFinanceSettings()
  const settingsReady = useFinanceSettingsReady()
  const today = useSchoolToday()
  const calendar = calendarKind(settings.calendarSystem)
  const { format } = useCurrency(settings, { platformLanguage: i18n.language })
  const contract = useFinanceFlag('finS6Contracts')
  const persona: AccountsPersona = useIsSchoolLead(schoolId) ? 'leader' : 'accountant'
  const gradeLabel = (g: string) => gradeLabelOf(g, t)
  const day = (iso: string) => shortDay(iso, calendar, lang)
  // Paisa only where there are any (57,388.87, not 57,389).
  const money = (n: number) => (settingsReady ? format(n, { decimals: Math.round(n * 100) % 100 === 0 ? 0 : 2 }) : '—')

  const go = useCallback(
    (next: ListSearch) => void navigate({ to: '/accounts', search: ((prev: Record<string, unknown>) => ({ ...prev, ...next })) as never, replace: true }),
    [navigate],
  )

  const summaryQuery = useStudentAccountSummary(schoolId, { enrollment: 'active' })
  const summary = summaryQuery.data
  const counted = summary && !summary.truncated ? summary : null
  const owing = counted ? (counted.accounts?.owes ?? counted.accountsWithBalance) : null
  const everyone = counted ? (counted.accounts?.total ?? counted.totalAccounts) : null

  const [remindQueue, setRemindQueue] = useState<AccountRow[]>([])
  const [promise, setPromise] = useState<AccountRow | null>(null)
  const [printing, setPrinting] = useState<{ done: number; count: number } | null>(null)
  const [selecting, setSelecting] = useState(false)
  const notes = useCreateCollectionNote(schoolId)
  const statement = useDownloadStatementPdf()

  const printStatements = async (rows: readonly AccountRow[]) => {
    setPrinting({ done: 0, count: rows.length })
    try {
      for (const [i, r] of rows.entries()) {
        await statement.mutateAsync({ schoolId, accountId: r.account.id, studentName: r.name })
        setPrinting({ done: i + 1, count: rows.length })
      }
    } finally {
      setPrinting(null)
    }
  }

  const bulk: SheetBulkAction<AccountRow>[] = [
    ...(persona === 'accountant'
      ? [
          {
            id: 'print',
            label: () => (printing ? k('bulk.printing', { done: num(printing.done), count: num(printing.count) }) : k('bulk.print')),
            icon: <Printer className="h-4 w-4" aria-hidden="true" />,
            disabledReason: () => (printing ? k('bulk.printing', { done: num(printing.done), count: num(printing.count) }) : undefined),
            run: (rows: readonly AccountRow[]) => void printStatements(rows),
          },
        ]
      : []),
    {
      id: 'remind',
      label: (count) => k('bulk.remind', { count, n: num(count) }),
      icon: <Send className="h-4 w-4" aria-hidden="true" />,
      primary: true,
      run: (rows) => setRemindQueue([...rows]),
    },
  ]

  const grades = useMemo(() => [...new Set((summary?.byGrade ?? []).map((g) => g.gradeLevel))].sort(compareGrades), [summary?.byGrade])
  const sheet = accountsSheet({ persona, t, money, day, gradeLabel, grades, contract, bulk })
  const url = useTableUrlState(search as Record<string, unknown>, go, sheet)

  const preset = presetOf(url.preset, persona, contract)
  const query = url.query.q?.trim() ?? ''
  const searching = query.length >= MIN_SEARCH
  const grade = url.filter('grade')
  const list = useStudentAccountsInfinite(schoolId, accountsParams(preset, { query: searching ? query : null, grade, contract }))
  const rows = useMemo(
    () =>
      list.items
        .filter((a) => contract || !grade || a.gradeLevel === grade)
        .filter((a) => searching || preset !== 'promised' || promisedThisWeek(a, today))
        .map(accountRow),
    [list.items, contract, grade, searching, preset, today],
  )

  // Arriving from Today's "Find a student": the search field takes focus once.
  useEffect(() => {
    if (search.focus !== 'search') return
    requestAnimationFrame(() => document.querySelector<HTMLInputElement>('[data-table-toolbar] input, input[type="search"]')?.focus())
    go({ focus: undefined })
  }, [search.focus, go])

  // The summary counts no 30+ days late accounts (its `late` is every late account): the chip counts the
  // 30+ list once it is read to the end, and keeps that count while another preset is on.
  const [late30, setLate30] = useState<number | null>(null)
  const late30Read = preset === 'late30' && !searching && !grade && !list.isLoading && !list.error && !list.hasMore ? rows.length : null
  useEffect(() => {
    if (late30Read !== null) setLate30(late30Read)
  }, [late30Read])

  // Counts add up only for the whole list: with a search or a class on, the presets go without them (DT-1).
  const counts =
    counted && !searching && !grade
      ? persona === 'accountant'
        ? { ...(late30 !== null ? { '': late30 } : {}), ...(contract ? { plan: counted.accounts?.onAgreement } : {}), owes: owing, everyone }
        : { ...(counted.accounts ? { '': counted.accounts.over60 } : {}), owes: owing, everyone }
      : undefined
  const presetTotal = searching || grade ? undefined : (counts as Record<string, number | null | undefined> | undefined)?.[url.preset ?? '']
  const definedCounts = counts ? (Object.fromEntries(Object.entries(counts).filter(([, v]) => typeof v === 'number')) as Record<string, number>) : undefined

  const selection = useListSelection({ pageIds: rows.map(sheet.rowId), phone: selecting, resetKey: JSON.stringify(listQueryKey(url.query)) })
  const openRow = !phone && search.sel ? rows.find((r) => r.account.studentId === search.sel) : undefined
  const focusRow = (id: string) => requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-row-id="${CSS.escape(id)}"]`)?.focus())
  const openAccount = (r: AccountRow) => void navigate({ to: '/accounts/$studentId', params: { studentId: r.account.studentId } })
  const onOpen = (r: AccountRow | undefined) => {
    if (r && phone) return openAccount(r)
    const was = search.sel
    go({ sel: r && r.account.studentId !== was ? r.account.studentId : undefined })
    if (!r && was) focusRow(was)
  }

  const order = searching ? null : presetOrder(preset, contract)
  const shown = num(rows.length)
  const total = typeof presetTotal === 'number' ? num(presetTotal) : null
  const foot = searching
    ? k('foot.search')
    : preset === 'promised'
      ? k('foot.promised', { loaded: num(list.items.length) })
      : order === 'daysLate'
        ? total ? k('foot.daysLate', { shown, total }) : k('foot.daysLateNoTotal', { shown })
        : order === 'owed'
          ? total ? k('foot.owed', { shown, total }) : k('foot.owedNoTotal', { shown })
          : order === 'name' && total
            ? k('foot.name', { shown, total })
            : k('foot.plain', { shown })

  const exportRows = () => {
    const head = ['Student', 'Class', 'Guardian', 'Phone', 'Owes', 'Days late', 'Last contact']
    const cells = rows.map((r) => [r.name, r.grade ? gradeLabel(r.grade) : '', r.contact?.name ?? '', r.contact?.phone ?? '', r.owed, r.daysLate ?? '', r.account.promise?.promisedDate ?? r.account.lastNotice?.sentAt?.slice(0, 10) ?? ''])
    const csv = [head, ...cells].map((row) => row.map(csvCell).join(',')).join('\n')
    const href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = href
    a.download = `student-accounts-${today}.csv`
    a.click()
    URL.revokeObjectURL(href)
  }

  const exportOff = rows.length === 0 || list.hasMore
  const exportLink = (
    <span title={exportOff ? (rows.length === 0 ? k('exportNone') : k('exportMore')) : undefined} className="inline-flex">
      <button type="button" onClick={exportRows} disabled={exportOff} aria-describedby={exportOff ? 'export-why' : undefined} className={buttonVariants({ variant: 'link' })}>
        <Download className="h-4 w-4" aria-hidden="true" />
        {k('export')}
      </button>
      {exportOff && <span id="export-why" className="sr-only">{rows.length === 0 ? k('exportNone') : k('exportMore')}</span>}
    </span>
  )
  const fresh = summaryQuery.dataUpdatedAt ? <FreshLine asOf={summaryQuery.dataUpdatedAt} /> : null

  const paidUp = !!counted && owing === 0 && preset !== 'everyone' && !searching
  const sub = paidUp ? k('paid.title') : counted && owing !== null ? k('sub', { count: owing, n: num(owing), amount: money(counted.totalOutstanding) }) : undefined
  const retry = () => void list.refetch()
  const loadFailure = (
    <InlineAlert variant="danger">
      <span className="flex flex-wrap items-center justify-between gap-3">
        {k('empty.error')}
        <Button variant="outline" size="sm" onClick={retry}>{k('empty.retry')}</Button>
      </span>
    </InlineAlert>
  )
  const state = list.isLoading || !settingsReady ? 'loading' : rows.length > 0 ? null : list.error ? 'error' : searching || grade ? 'filtered' : 'empty'
  const emptyView =
    state === 'error' ? (
      loadFailure
    ) : state === 'empty' ? (
      <EmptyState
        className="rounded-2xl bg-background-secondary"
        title={k(`empty.${preset}`)}
        action={preset !== 'owes' && preset !== 'everyone' ? <Button variant="outline" size="sm" onClick={() => url.setPreset('owes')}>{k('empty.seeOwes')}</Button> : undefined}
      />
    ) : state === 'filtered' ? (
      <EmptyState
        className="rounded-2xl bg-background-secondary"
        title={k('empty.filtered')}
        action={<Button variant="outline" size="sm" onClick={url.clear}>{k('empty.clear')}</Button>}
      />
    ) : undefined

  if (!schoolId) return <div className="p-6 text-center text-sm text-text-tertiary">{t('studentAccount.selectSchool')}</div>

  const body = paidUp ? (
    <AccountsPaidUp
      t={t}
      num={num}
      everyone={everyone}
      inCredit={counted?.advances?.accounts ?? null}
      wide={!phone}
      onSeeAll={() => url.setPreset('everyone')}
    />
  ) : (
    <>
      {list.error && rows.length > 0 && loadFailure}
      <TableBeside
        kind="quick"
        side={
          openRow ? (
            <AccountQuickLook
              key={openRow.account.studentId}
              row={openRow}
              persona={persona}
              schoolId={schoolId}
              contract={contract}
              t={t}
              money={money}
              day={day}
              gradeLabel={gradeLabel}
              onClose={() => onOpen(undefined)}
              onPay={() => void navigate({ to: '/payments/record', search: { studentId: openRow.account.studentId }, state: carryName(openRow.name) })}
              onPromise={() => setPromise(openRow)}
              onRemind={() => setRemindQueue([openRow])}
              onOpen={() => openAccount(openRow)}
            />
          ) : undefined
        }
      >
        <DataTable
          sheet={sheet}
          rows={rows}
          url={url}
          counts={definedCounts}
          total={typeof presetTotal === 'number' ? presetTotal : undefined}
          selection={selection}
          openId={openRow?.account.studentId}
          onOpen={onOpen}
          selecting={selecting}
          onSelecting={setSelecting}
          sortOnDevice={false}
          view={search.view === 'cards' ? 'cards' : 'list'}
          onView={(v) => {
            selection.clear()
            go({ view: v === 'cards' ? 'cards' : undefined })
          }}
          state={state}
          onRetry={retry}
          stateView={emptyView}
          bulkNote={(picked) => <span className="whitespace-nowrap text-sm text-text-secondary">{k('bulk.owed', { amount: money(picked.reduce((s, r) => s + r.owed, 0)) })}</span>}
          foot={state ? undefined : foot}
          onEndReached={list.hasMore && !list.isFetchingNextPage ? () => list.loadMore() : undefined}
          loadingMoreLabel={list.isFetchingNextPage ? k('foot.loadMore') : undefined}
        />
      </TableBeside>
    </>
  )

  const dialogs = (
    <>
      {remindQueue[0] && (
        <RemindDialog
          key={remindQueue[0].account.studentId}
          studentName={remindQueue[0].name}
          family={remindQueue[0].account.familyName ?? remindQueue[0].contact?.name ?? remindQueue[0].name}
          amount={money(remindQueue[0].owed)}
          oldestDue={remindQueue[0].account.oldestDueDate ? dayLabel(remindQueue[0].account.oldestDueDate, calendar, lang) : undefined}
          phone={remindQueue[0].contact?.phone}
          brokenPromise={remindQueue[0].account.followUp?.reasons.some((r) => r.code === 'PROMISE_BROKEN')}
          onSent={async (text) => {
            await notes.mutateAsync({ kind: 'notice', studentId: remindQueue[0].account.studentId, channel: 'whatsapp', text })
          }}
          onClose={() => {
            setRemindQueue((q) => q.slice(1))
            if (remindQueue.length === 1) selection.clear()
          }}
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
    </>
  )

  if (phone)
    return (
      <>
        <OfflineBanner />
        <MobilePageFrame chrome="root" title={k('title')}>
          {sub && <p className="m-0 text-phone-footnote leading-4.5 text-text-secondary">{sub}</p>}
          {fresh}
          {body}
        </MobilePageFrame>
        {dialogs}
      </>
    )

  return (
    <div className="flex flex-col gap-4 p-6">
      <OfflineBanner />
      <PageHero
        variant="page"
        title={k('title')}
        description={sub}
        menu={paidUp ? undefined : exportLink}
      />
      {fresh}
      {body}
      {dialogs}
    </div>
  )
}
