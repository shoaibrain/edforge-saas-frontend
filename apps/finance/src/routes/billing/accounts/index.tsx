/**
 * Accounts (design 2.0, finance-accounts-accounts): which families to call
 * today. One shared DataTable on every width. The accountant opens on 30 or
 * more days late with the parent's phone, everyone else on 60 or more
 * (`accountsLens`); All lists every account, one server page at a time, and
 * search reads every account. Late figures are the server's ranking of the
 * accounts with something past due. A row opens its quick look beside the
 * table (`?sel=`); a phone opens the account. The address holds the view.
 * Route: /finance/accounts.
 */
import { schoolDayOf } from '@edforge/date-utils'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { ChevronRight, Download } from 'lucide-react'
import { carryName } from '@edforge/config/carried-name'
import { useDockPlace } from '@edforge/config/dock-place'
import { appLinkClick } from '@edforge/config/school-context-channel'
import { useTranslation } from '@edforge/i18n'
import { Button, DataTable, ErrorState, InlineAlert, MobilePageFrame, PageActions, PageHero, TableBeside, buttonVariants, cn, useIsPhone, useTableUrlState, type ListSearch, type ListStateKind } from '@edforge/ui'
import { csvCell } from '@edforge/ui/csv'
import { useFinanceFlag, useIsSchoolAccountant, usePermission, usePersonas } from '@edforge/abac'
import { owedSummary, useAcademicYears, useAccountFamilies, useCreateCollectionNote, useDashboardSummary, useStudentAccountSummary, useStudentAccountsInfinite } from '@edforge/finance-services'
import { formatCurrency } from '@aibrains/shared-types/utils/currency'
import { hasFraction, normalizeCurrencyLocale, useCurrency } from '@edforge/types/use-currency'
import { useAppStore } from '../../../stores/app.store'
import { useFinanceSettings, useFinanceSettingsReady } from '../../../layouts/FinanceLayout'
import { useSchoolToday } from '../../../hooks/useSchoolToday'
import BillsView from './bills'
import { adShort, calendarKind, dayLabel, type AccountsSearch } from '../../../lib/finance'
import { accountsLens } from '../../../lib/money/accounts'
import { isFinancePersona } from '../../../lib/money/rights'
import { useCanMoney } from '../../../lib/money/useCanMoney'
import { gradeLabelOf } from '../../../components/billing/generate-invoice/labels'
import { compareGrades } from '../../../components/billing/generate-invoice/selection'
import { AccountFamiliesList } from '../../../components/billing/accounts-list/AccountFamiliesList'
import { AccountQuickLook } from '../../../components/billing/accounts-list/AccountQuickLook'
import { accountsSheet, lastContact } from '../../../components/billing/accounts-list/accounts-sheet'
import { accountListParams, cutAtFirstPage, accountsViewOf, loadedAccountsView, type AccountRow } from '../../../components/billing/accounts-list/accounts-view'
import { useAccountsList } from '../../../components/billing/accounts-list/useAccountsList'
import { PromiseDialog } from '../../../components/billing/follow-up/PromiseDialog'
import { RemindDialog } from '../../../components/billing/follow-up/RemindDialog'

/** The student list is Academics'; not every role that opens accounts has it in its sidebar. */
const STUDENTS_HREF = '/academics/students'

export default function StudentAccountsPage() {
  const view = (useSearch({ strict: false }) as { view?: string }).view
  return view === 'bills' ? <BillsView /> : <ByFamily />
}

function ByFamily() {
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? ''
  const { t } = useTranslation('payments')
  if (!schoolId) return <div className="p-6 text-center text-sm text-[rgb(var(--text-secondary))]">{t('studentAccount.selectSchool')}</div>
  return <Accounts key={schoolId} schoolId={schoolId} />
}

function Accounts({ schoolId }: { schoolId: string }) {
  const { t, i18n } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`accountsFamily.${key}`, o)
  const l = (key: string, o?: Record<string, unknown>) => t(`accountsList.${key}`, o)
  const lang = i18n.language?.startsWith('ne') ? 'ne' : 'en'
  const phone = useIsPhone()
  const navigate = useNavigate()
  const raw = useSearch({ strict: false }) as AccountsSearch
  const settings = useFinanceSettings()
  const settingsReady = useFinanceSettingsReady()
  const today = useSchoolToday()
  const calendar = calendarKind(settings.calendarSystem)
  const { format } = useCurrency(settings, { platformLanguage: i18n.language })
  // Paisa or cents only where there are any.
  const money = (n: number) => (settingsReady ? format(n, { decimals: Math.round(n * 100) % 100 === 0 ? 0 : 2 }) : '—')
  const day = (iso: string) => dayLabel(iso, calendar, lang)
  const shortDay = (iso: string) => (calendar === 'bs' ? day(iso) : adShort(iso, lang))
  const figure = (n: number) => (settingsReady ? formatCurrency(n, settings.currency, { showSymbol: false, decimals: hasFraction(n) ? 2 : 0, locale: normalizeCurrencyLocale(i18n.language) }) : '—')
  const gradeLabel = (g: string) => gradeLabelOf(g, t)

  const personas = usePersonas(undefined, schoolId).filter(isFinancePersona)
  const accountant = accountsLens(personas).columns === 'parent-phone'
  const lateFrom = accountant ? 30 : 60
  const canTake = useCanMoney(schoolId)('take-payment')
  const contract = useFinanceFlag('finS6Contracts')
  const canViewStudents = usePermission('view', 'students', schoolId)
  const isAccountant = useIsSchoolAccountant(schoolId)
  // The money pages an accountant has no place for are linked here.
  const moneyWays = isAccountant
    ? [
        { href: '/finance/accounts?view=bills', label: t('overviewPage.hero.links.invoices') },
        { href: '/finance/agreements', label: t('overviewPage.hero.links.agreements') },
        { href: '/finance/configuration/discount-rules', label: t('overviewPage.hero.links.discounts') },
      ]
    : []

  const view = accountsViewOf(raw)
  const query = raw.q?.trim() ?? ''
  const searching = query.length >= 2
  const enrolledOnly = view.status !== 'all'
  const byFamily = contract && raw.group === 'family'

  // Who is late, ranked by the server with who to call. Read once for both late presets and their counts.
  const lateParams = accountListParams({ status: view.status, sort: view.order === 'amount' ? 'owed' : 'late', grade: view.grade, show: view.show }, 'late', null, contract)
  const late = useStudentAccountsInfinite(schoolId, lateParams)
  const lateCut = cutAtFirstPage(lateParams, late.items.length, late.hasMore)
  // Every account a page at a time, or the search over every account. Not read while only the late list shows.
  const all = useAccountsList(
    searching || view.chip === 'all' ? schoolId : '',
    accountListParams({ status: view.status, grade: view.grade, show: view.show }, view.show === 'owes' ? 'owes' : 'all', searching ? query : null, contract),
  )
  // The late rows stay until the first answer to a search arrives, so typing never empties the list.
  const onLate = view.chip !== 'all' && (!searching || all.isLoading)
  const list = onLate ? late : all
  const families = useAccountFamilies(schoolId, { enabled: byFamily })
  const summaryRead = useStudentAccountSummary(schoolId, enrolledOnly ? { enrollment: 'active' } : undefined)
  const summary = summaryRead.data
  const year = (useAcademicYears(schoolId).data ?? []).find((y) => y.isCurrent)
  const yearSummary = useDashboardSummary(schoolId, { academicYear: year?.name }, { enabled: !!year?.name })
  const owed = yearSummary.data ? owedSummary(yearSummary.data) : null
  const owedNow = owed?.ok ? owed.owed : null

  const lateRows = useMemo(() => loadedAccountsView(late.items, view.grade, compareGrades, { ranked: true }).rows, [late.items, view.grade])
  const inPreset = (r: AccountRow, chip: 'late' | 'promised') => (chip === 'late' ? (r.daysLate ?? 0) >= lateFrom : r.account.promise?.state === 'pending')
  const loaded = useMemo(() => loadedAccountsView(all.items, view.grade, compareGrades, { ranked: true }), [all.items, view.grade])
  const rows = onLate ? lateRows.filter((r) => inPreset(r, view.chip as 'late' | 'promised')) : loaded.rows
  // Pages come most days late first: once a loaded row falls short of the preset, no later page holds one that does not.
  const pastPreset = view.chip === 'late' && lateParams.sort === 'daysLate' && lateRows.some((r) => !inPreset(r, 'late'))
  const grades = useMemo(() => [...new Set([...all.items, ...late.items].flatMap((a) => (a.gradeLevel ? [a.gradeLevel] : [])))].sort(compareGrades), [all.items, late.items])
  // A page of the contract list, in follow-up order, can hold nobody late enough for the preset while later pages do.
  // Without the contract the pages come most days late first, so the first one already answers that.
  const readOn = contract && onLate && rows.length === 0 && late.hasMore && !late.isLoading && !late.isFetchingNextPage && !late.error
  const loadMoreLate = late.loadMore
  useEffect(() => {
    if (readOn) void loadMoreLate()
  }, [readOn, loadMoreLate])
  // A count over part of the accounts would read as the whole, so it is left out.
  const lateKnown = !late.isLoading && !late.hasMore && !lateCut && !late.partial && !late.error
  const counts: Record<string, number> = {
    ...(summary && !summary.truncated ? { '': summary.totalAccounts } : {}),
    ...(lateKnown ? { late: lateRows.filter((r) => inPreset(r, 'late')).length, promised: lateRows.filter((r) => inPreset(r, 'promised')).length } : {}),
  }

  // The opening preset is a shortcut to who to chase. When nobody is that late, the page opens on who owes instead.
  const opening = raw.chip === undefined && view.chip === 'late' && !view.grade && !query
  const firstPageTells = lateParams.sort === 'daysLate' && !late.isLoading && !late.partial && !late.error
  const noneThatLate = (lateKnown || firstPageTells) && !view.grade && !lateRows.some((r) => inPreset(r, 'late'))
  const paidUp = !!summary && !summary.truncated && summary.accountsWithBalance === 0
  const openingEmpty = opening && noneThatLate
  const fallingBack = openingEmpty && !summaryRead.isLoading && !paidUp

  const sheet = accountsSheet({ t, money, figure, day: shortDay, gradeLabel, accountant, promised: view.chip === 'promised', lateFrom, grades, contract, ranked: onLate, phone })
  const go = (next: ListSearch) =>
    void navigate({
      to: '/accounts',
      // The opening preset is the address with no chip; All is said.
      search: (prev: Record<string, unknown>) => {
        const out: Record<string, unknown> = { ...prev, flag: undefined, ...next }
        if ('chip' in next) out.chip = next.chip === 'late' ? undefined : (next.chip ?? 'all')
        return out
      },
      replace: true,
    })
  const url = useTableUrlState(
    { q: raw.q, sel: raw.sel, chip: view.chip === 'all' ? undefined : view.chip, grade: view.grade, status: view.status, show: view.show, order: view.order },
    go,
    sheet,
  )
  useEffect(() => {
    if (fallingBack) void navigate({ to: '/accounts', search: (prev: Record<string, unknown>): Record<string, unknown> => ({ ...prev, chip: 'all', show: 'owes' }), replace: true })
  }, [fallingBack, navigate])

  const selected = raw.sel ? rows.find((r) => r.account.studentId === raw.sel) : undefined
  const close = () => {
    const id = raw.sel
    url.select(undefined)
    if (id) requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-row-id="${id}"]`)?.focus())
  }
  const openAccount = (r: AccountRow) => void navigate({ to: '/accounts/$studentId', params: { studentId: r.account.studentId } })
  const pay = (r: AccountRow) => void navigate({ to: '/payments/record', search: { studentId: r.account.studentId }, state: carryName(r.name) })

  const [remind, setRemind] = useState<AccountRow | null>(null)
  const [promise, setPromise] = useState<AccountRow | null>(null)
  const notes = useCreateCollectionNote(schoolId)

  // A later page that failed leaves a preset or grade with no rows: the unread pages may hold matches.
  const failed = !!list.error && (list.items.length === 0 || rows.length === 0)
  const state: ListStateKind | null = failed ? 'error' : !settingsReady || (list.isLoading && list.items.length === 0) || readOn || (openingEmpty && !paidUp) ? 'loading' : rows.length === 0 ? (!openingEmpty && (url.narrowed || view.chip !== 'all') ? 'filtered' : 'empty') : null

  // Every row of the view, once every page is loaded: an export of a part would read as the whole.
  const exportRows = () => {
    const head = ['Student', 'Grade', 'Owed', 'Late', 'Previous dues', 'Days late', 'Parent', 'Phone', 'Last contact', 'Last payment']
    const cells = rows.map((r) => [r.name, r.grade ?? '', r.owed, r.late ?? '', r.previous, r.daysLate ?? '', r.contact?.name ?? '', r.contact?.phone ?? '', lastContact(r, t, day) ?? '', schoolDayOf(r.account.lastPaymentDate) ?? ''])
    const csv = [head, ...cells].map((row) => row.map(csvCell).join(',')).join('\n')
    const href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = href
    a.download = `student-accounts-${today}.csv`
    a.click()
    URL.revokeObjectURL(href)
  }
  const moreRows = list.hasMore && !(onLate && pastPreset)
  const canExport = !state && !moreRows && !(onLate && lateCut)

  useDockPlace({
    shape: 'list',
    kind: l('title'),
    searchLabel: k('search'),
    find: { placeholder: k('search'), value: raw.q ?? '', onChange: (value) => url.set({ q: value || undefined }), matches: state === 'loading' ? undefined : rows.length },
  })

  // What the design's toolbar has no pill for: each is one choice under More, said in a line while it is on.
  const shows = [
    ['owes', k('showOwes')],
    ...(contract
      ? [
          ['over60', l('toolbar.showOver60')],
          ['previousDues', l('toolbar.showPreviousDues')],
          ['onAgreement', l('toolbar.showOnAgreement')],
          ['neverPaid', l('toolbar.showNeverPaid')],
        ]
      : []),
  ] as [NonNullable<AccountsSearch['show']>, string][]
  const toPromises = !accountant && view.chip !== 'promised'
  const more = [
    ...(toPromises ? [{ label: k('preset.promised'), onSelect: () => go({ chip: 'promised', sel: undefined }) }] : []),
    ...shows.filter(([value]) => value !== view.show).map(([value, label]) => ({ label, onSelect: () => go({ show: value, sel: undefined }) })),
    { label: enrolledOnly ? k('withLeavers') : k('enrolledOnly'), onSelect: () => go({ status: enrolledOnly ? 'all' : undefined, sel: undefined }) },
    ...(onLate ? [{ label: view.order === 'amount' ? k(contract ? 'byFollowUp' : 'byDays') : k('byAmount'), onSelect: () => go({ order: view.order === 'amount' ? undefined : 'amount' }) }] : []),
    ...(contract ? [{ label: k('byFamily'), onSelect: () => go({ group: 'family', sel: undefined }) }] : []),
  ]
  const narrowedBy = [
    shows.find(([value]) => value === view.show)?.[1],
    enrolledOnly ? undefined : l('toolbar.anyStatus'),
    view.order === 'amount' ? l('toolbar.rankAmount') : undefined,
  ].filter(Boolean)

  // Both from one read, so the count and the amount cover the same students. An older server sends no count.
  const owingNow = (yearSummary.data as { studentsOwing?: number } | undefined)?.studentsOwing
  const subtitle = owingNow !== undefined && owedNow !== null ? k('subtitle', { count: owingNow, amount: money(owedNow) }) : undefined
  const readAt = summaryRead.dataUpdatedAt
    ? new Intl.DateTimeFormat(lang === 'ne' ? 'ne-NP' : 'en-US', { hour: 'numeric', minute: '2-digit', timeZone: settings.timezone || undefined }).format(summaryRead.dataUpdatedAt)
    : ''
  const head = subtitle && (
    <>
      {subtitle}
      {readAt && <span className="block tabular-nums touch:text-phone-footnote">{k('asOf', { time: readAt })}</span>}
    </>
  )
  const filteredNote = view.grade && !contract && all.hasMore && !onLate ? l('phone.filteredLoadedNoTotal', { loaded: all.items.length }) : undefined
  const noneLateNote = view.chip === 'all' && view.show === 'owes' && noneThatLate ? k('noneLate', { days: lateFrom }) : undefined
  const note =
    noneLateNote || filteredNote || (!phone && narrowedBy.length > 0) ? (
      <span className="flex flex-wrap items-center gap-2">
        {noneLateNote}
        {filteredNote}
        {!phone && narrowedBy.length > 0 && (
          <>
            {!noneLateNote && narrowedBy.join(' · ')}
            <button type="button" className="font-semibold text-tint hover:underline" onClick={() => go({ show: undefined, status: undefined, order: undefined })}>
              {l('empty.clear')}
            </button>
          </>
        )}
      </span>
    ) : undefined

  const footKey = contract && view.order !== 'amount' ? 'footFollowUp' : 'foot'
  // A count is only said when these rows are all there are.
  const countable = !moreRows && !lateCut && !late.partial
  const table = (
    <TableBeside
      kind="quick"
      className="scroll-mt-14"
      side={
        selected && !phone ? (
          <AccountQuickLook
            key={selected.account.studentId}
            row={selected}
            schoolId={schoolId}
            today={today}
            calendar={calendar}
            lang={lang}
            money={money}
            gradeLabel={gradeLabel}
            onClose={close}
            returnFocus={() => undefined}
            onPay={canTake ? () => pay(selected) : undefined}
            onOpen={() => openAccount(selected)}
            {...(contract && selected.account.followUp ? { onPromise: () => setPromise(selected) } : {})}
            // Nobody may be contacted for this student: nothing to send.
            {...(contract && selected.account.followUp && selected.contact !== null ? { onRemind: () => setRemind(selected) } : {})}
          />
        ) : undefined
      }
    >
      <DataTable
        sheet={sheet}
        rows={rows}
        url={url}
        counts={counts}
        openId={selected?.account.studentId}
        onOpen={(r) => (!r ? close() : phone ? openAccount(r) : url.toggle(r.account.studentId))}
        state={state}
        stateView={
          state === 'error' ? (
            <ErrorState title={l('empty.error')} onRetry={() => void list.refetch()} />
          ) : // While pages are left, an empty view is "none found yet", never "none".
          state && state !== 'loading' && list.hasMore ? (
            <div className="flex flex-col items-center gap-3 px-6 py-12 text-center text-sm text-[rgb(var(--text-secondary))]">
              <p role="status">{l('empty.soFar')}</p>
              <Button variant="secondary" size="sm" disabled={list.isFetchingNextPage} onClick={() => void list.loadMore()}>
                {l('empty.loadMore')}
              </Button>
            </div>
          ) : undefined
        }
        note={note}
        more={phone ? undefined : more}
        foot={onLate && !state ? (view.chip === 'promised' ? k('footPromised') : countable ? k(`${footKey}Counted`, { count: rows.length }) : k(footKey)) : undefined}
        onEndReached={moreRows ? () => list.loadMore() : undefined}
      />
    </TableBeside>
  )

  const body = (
    <>
      {onLate && late.partial && (
        <InlineAlert variant="warning">
          <span className="flex flex-wrap items-center gap-3">
            {l('empty.latePartial')}
            <button type="button" className="font-semibold underline" onClick={() => void late.refetch()}>{l('empty.retry')}</button>
          </span>
        </InlineAlert>
      )}
      {onLate && lateCut && <InlineAlert variant="info">{l('empty.lateByAmountCut')}</InlineAlert>}
      {byFamily && (
        <Button variant="secondary" size="sm" className="self-start" onClick={() => go({ group: undefined, sel: undefined })}>
          {k('byStudent')}
        </Button>
      )}
      {byFamily && families.error && families.items.length === 0 ? (
        <ErrorState size="inline" title={l('empty.error')} onRetry={() => void families.refetch()} />
      ) : byFamily ? (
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
      ) : (
        table
      )}
      {remind && (
        <RemindDialog
          studentName={remind.name}
          family={remind.account.familyName ?? remind.contact?.name ?? remind.name}
          amount={money(remind.owed)}
          oldestDue={remind.account.oldestDueDate ? day(remind.account.oldestDueDate) : undefined}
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
    </>
  )

  // The drawing has nothing between the title and the list, so the other ways in follow it.
  const ways = [...(canViewStudents ? [{ href: STUDENTS_HREF, label: l('students') }] : []), ...moneyWays]
  const below = (
    <div className="flex flex-wrap items-center gap-x-5">
      {phone && toPromises && !byFamily && (
        <button type="button" onClick={() => go({ chip: 'promised', sel: undefined })} className="inline-flex min-h-11 items-center gap-1 text-phone-subhead font-medium text-[rgb(var(--tint-ink))]">
          {k('preset.promised')}
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
      {phone && contract && !byFamily && (
        <button type="button" onClick={() => go({ group: 'family', sel: undefined })} className="inline-flex min-h-11 items-center gap-1 text-phone-subhead font-medium text-[rgb(var(--tint-ink))]">
          {k('byFamily')}
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
      {ways.map((way) => (
        <a key={way.href} href={way.href} onClick={appLinkClick(way.href)} className={`inline-flex min-h-11 items-center gap-1 font-medium text-[rgb(var(--tint-ink))] ${phone ? 'text-phone-subhead' : 'text-sm'}`}>
          {way.label}
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </a>
      ))}
    </div>
  )

  if (phone) {
    return (
      <MobilePageFrame title={l('title')} chrome="root">
        {head && <p className="-mt-3 -mb-1 text-phone-subhead leading-5.5 text-[rgb(var(--text-secondary))]">{head}</p>}
        {body}
        {below}
      </MobilePageFrame>
    )
  }

  return (
    <div className="flex flex-col gap-4 px-6 pb-24 lg:px-8">
      <PageHero
        variant="page"
        title={l('title')}
        description={head}
        descriptionBelow
        // As drawn, Export stands level with the title, not with the foot of the two lines under it.
        className="md:[&>div]:items-start"
        menu={
          <PageActions
            secondary={[
              {
                label: l('export'),
                icon: <Download className="h-4 w-4" aria-hidden="true" />,
                onSelect: exportRows,
                disabled: !canExport,
                node: (
                  <button type="button" onClick={exportRows} disabled={!canExport} className={cn(buttonVariants({ variant: 'ghost' }), 'text-tint')}>
                    <Download className="h-4 w-4" aria-hidden="true" />
                    {l('export')}
                  </button>
                ),
              },
            ]}
          />
        }
      />
      {body}
      {below}
    </div>
  )
}
