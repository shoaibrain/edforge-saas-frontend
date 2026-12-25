/**
 * Student accounts on a phone, the counter's front door (#717 spec §5.2): the
 * server searches every account by name or student number; with no search,
 * the students who owe, paged by the server. Two reads: the summary and the
 * first page. Owing is not an error, so amounts are not red; lateness shows
 * on the account.
 *
 * It is the one data view (#756 §6.5): a root page, the toolbar, the
 * Grade filter over the loaded accounts, chips, and the honest
 * filtered-empty state. Overdue (more than 30 days, under 30 days) waits for
 * the account list to send an overdue age; Show and Sort by are gone with the
 * page's own sheet.
 *
 * Board F3 (#765) titles it Accounts, as the dock does. Once the
 * server says how much of a balance is past due (`overdueAmount`,
 * edforge#1612), only that part is in danger ink: a balance all overdue is
 * drawn in danger ink, as the board does; one partly overdue keeps the
 * balance in primary ink with "NPR 1,800 overdue" beneath it. The meta line
 * adds "N invoices" from `openInvoiceCount`. Without those fields, and on
 * its side, a row is as before: the balance also holds what is not due yet,
 * so it stays in primary ink.
 *
 * B-5: with no search, the list covers enrolled students; the sheet's Status
 * (Any status) drops that, and a row names a status other than active.
 *
 * S8-05: rows are the Student accounts ListSpec's card slots, the same
 * fields the desktop table reads.
 */
import { useEffect, useMemo, useState } from 'react'
import { useFinanceFlag, useIsSchoolAccountant, usePermission } from '@edforge/abac'
import { appLinkClick } from '@edforge/config/school-context-channel'
import { ChevronRight } from 'lucide-react'
import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import {
  Button,
  Figure,
  FilterSheet,
  ListFilterEmpty,
  ListToolbar,
  MobileCardList,
  MobileCardRow,
  MobilePageFrame,
  OfflineBanner,
  RowInitials,
  cardSlots,
  decodeFilters,
  encodeFilters,
  useListFilters,
} from '@edforge/ui'
import { personPicture } from '@edforge/ui/avatar'
import { owedSummary, useCreateCollectionNote, useCurrentAcademicYear, useDashboardSummary, useStudentAccountsInfinite } from '@edforge/finance-services'
import { useCurrency } from '@edforge/types/use-currency'
import type { StudentAccount } from '@edforge/types'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { calendarKind, dayLabel, withPageReset, type AccountsSearch } from '../../../lib/finance'
import { useSchoolToday } from '../../../hooks/useSchoolToday'
import { FollowUpActions, FollowUpCell, FollowUpViewToggle } from '../follow-up/FollowUpCell'
import { PromiseDialog } from '../follow-up/PromiseDialog'
import { RemindDialog } from '../follow-up/RemindDialog'
import { accountFilters, accountGroups, accountsAnyStatus } from '../../../lib/phone-list-filters'
import { gradeLabelOf } from '../generate-invoice/labels'
import { useLocalNumbers } from '../../../hooks/useLocalNumbers'
import { ContactCell, accountsListSpec, statusLabel } from './accounts-list-spec'
import { accountChipOf, accountListParams, accountRow, type AccountRow } from './accounts-view'

const MIN_SEARCH = 2
const PAGE = 50

export function PhoneAccounts({ schoolId, search }: { schoolId: string; search: AccountsSearch }) {
  const { t, i18n } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`accountsList.phone.${key}`, o)
  const { num } = useLocalNumbers()
  const navigate = useNavigate()
  const settings = useFinanceSettings()
  const { formatWhole, formatShort } = useCurrency(settings, { platformLanguage: i18n.language })
  const set = (patch: Partial<AccountsSearch>) =>
    void navigate({ to: '/accounts', search: ((prev: Record<string, unknown>) => ({ ...prev, ...withPageReset(patch) })) as never, replace: true })
  // Today's "Find a student" arrives with `focus=search`: honour it once, then drop it from the URL
  // so Back, a reload or a shared link does not raise the keyboard again (#777 QA A-8).
  const [focusSearch] = useState(search.focus === 'search')
  useEffect(() => {
    if (search.focus === undefined) return
    void navigate({ to: '/accounts', search: ((prev: Record<string, unknown>) => ({ ...prev, focus: undefined })) as never, replace: true })
  }, [search.focus, navigate])
  const query = search.q?.trim() ?? ''
  // A link to everyone (the desktop's All or Paid up) widens the list; it narrows nothing.
  const contract = useFinanceFlag('finS6Contracts')
  const canViewStudents = usePermission('view', 'students', schoolId)
  // A phone sends an accountant from the Finance page to Today (`phoneRedirect`), so the pages
  // that page links to, and no tab of theirs holds, are linked here.
  const isAccountant = useIsSchoolAccountant(schoolId)
  const ways = [
    ...(canViewStudents ? [{ href: '/academics/students', label: t('accountsList.students') }] : []),
    ...(isAccountant
      ? [
          { href: '/finance/invoices', label: t('overviewPage.hero.links.invoices') },
          { href: '/finance/agreements', label: t('overviewPage.hero.links.agreements') },
          { href: '/finance/configuration/discount-rules', label: t('overviewPage.hero.links.discounts') },
        ]
      : []),
  ]
  const lang = i18n.language?.startsWith('ne') ? 'ne' : 'en'
  const today = useSchoolToday()
  const [remind, setRemind] = useState<AccountRow | null>(null)
  const [promise, setPromise] = useState<AccountRow | null>(null)
  const notes = useCreateCollectionNote(schoolId)
  const chip = accountChipOf(search, contract)
  const everyone = chip === 'all'
  const searching = query.length >= MIN_SEARCH
  // Late (R4B-5, the overview's Late link): the server's ranking with who to call, kept in its order.
  const ranked = chip === 'late' && !searching
  const value = useMemo(() => accountFilters(search, decodeFilters(search.filters)), [search])
  // Enrolled students unless the sheet says Any status (B-5); a search finds anyone.
  const list = useStudentAccountsInfinite(schoolId, accountListParams({ status: accountsAnyStatus(value) ? 'all' : undefined, sort: search.sort }, everyone ? 'all' : ranked ? 'late' : 'owes', searching ? query : null, contract))
  // Owed is the owed model's (S3-08, L-1): the year's summary Finance and Today read, the year from the shell's cache.
  const yearName = useCurrentAcademicYear(schoolId).data?.name
  const yearSummary = useDashboardSummary(schoolId, { academicYear: yearName }, { enabled: !!yearName }).data
  const owed = yearSummary ? owedSummary(yearSummary) : null
  const nameOf = (a: StudentAccount) => a.studentFullName || a.studentName
  const groups = useMemo(() => accountGroups(t, list.items, (g) => gradeLabelOf(g, t), value), [t, list.items, value])
  const filters = useListFilters(groups, value, (next) => set({ filters: encodeFilters(next), grade: undefined, status: undefined, sel: undefined }))
  const picked = filters.filter(list.items)
  const rows = ranked ? picked : picked.sort((a, b) => b.balance - a.balance)
  const listName = t('phoneLists.accounts.list')

  const danger = 'text-[rgb(var(--state-danger-fg))]'
  const balanceOf = (a: StudentAccount) =>
    a.balance > 0 && a.overdueAmount !== undefined && a.overdueAmount > 0 ? (
      a.overdueAmount >= a.balance ? (
        <span className={danger}>
          {formatWhole(a.balance)}
          <span className="sr-only"> {k('overdue')}</span>
        </span>
      ) : (
        <span className="flex flex-col items-end">
          <span>{formatWhole(a.balance)}</span>
          <span className={`text-phone-footnote font-semibold ${danger}`}>{k('overdueAmount', { amount: formatWhole(a.overdueAmount) })}</span>
        </span>
      )
    ) : a.balance > 0 ? (
      formatWhole(a.balance)
    ) : a.balance < 0 ? (
      <span className="text-sm text-[rgb(var(--state-success-fg))]">{k('inCredit', { amount: formatWhole(-a.balance) })}</span>
    ) : (
      <span className="text-sm font-normal text-[rgb(var(--text-secondary))]">{k('paidUp')}</span>
    )

  // "Grade 8 · 2 invoices" once the server counts the account's open invoices.
  const metaOf = (a: StudentAccount) => {
    const parts = [
      ...(a.gradeLevel ? [gradeLabelOf(a.gradeLevel, t)] : []),
      ...[statusLabel(t, { account: a })].filter((s): s is string => !!s),
      ...(a.openInvoiceCount !== undefined && a.openInvoiceCount > 0 ? [k('openInvoices', { count: a.openInvoiceCount, n: num(a.openInvoiceCount) })] : []),
    ]
    return parts.length ? parts.join(' · ') : undefined
  }

  // "NPR 2.00 crore owed this year · NPR 31.4 lakh late": the figure Finance and Today show, never a sum of the pages loaded.
  const header =
    searching || filters.on ? undefined : everyone ? k('everyone') : owed?.ok ? (
      <Figure name="owed" value={owed.owed}>
        <Figure name="late" value={owed.late.amount > 0 ? owed.late.amount : null}>
          {k(owed.late.amount > 0 ? 'owedYearLate' : 'owedYear', { amount: formatShort(owed.owed), late: formatShort(owed.late.amount) })}
        </Figure>
      </Figure>
    ) : undefined
  const spec = accountsListSpec({
    t,
    money: formatWhole,
    calendar: calendarKind(settings.calendarSystem),
    lang,
    gradeLabel: (g) => gradeLabelOf(g, t),
    onOpen: () => {},
    phoneLine: (r) =>
      ranked ? (
        <span className="flex flex-col gap-1">
          {metaOf(r.account) && <span>{metaOf(r.account)}</span>}
          {followUpOn && r.account.followUp && <FollowUpCell account={r.account} t={t} dayLabel={(iso) => dayLabel(iso, 'ad', lang)} />}
          <ContactCell row={r} t={t} />
          {followUpOn && r.account.followUp && (
            <FollowUpActions large name={r.name} t={t} onRemind={() => setRemind(r)} onPromise={() => setPromise(r)} />
          )}
        </span>
      ) : (
        metaOf(r.account)
      ),
    phoneBalance: (r) => balanceOf(r.account),
    empty: everyone ? k('noAccounts') : ranked ? t('accountsList.empty.noneLate') : k('nobodyOwes'),
  })
  // Follow up first (edforge#1875): rows carry the ranking; a server that does not send it keeps the plain Late list.
  const followUpOn = contract && ranked && list.items.some((a) => a.followUp)
  const state = list.isLoading ? 'loading' : list.error ? 'error' : rows.length === 0 && !list.hasMore ? 'empty' : 'ready'

  // The year's summary counts invoices, not the accounts this list pages through: no "left to send" count.
  const nextPage = PAGE
  // The server cannot filter by grade yet (backend #1611), so Grade filters the pages loaded so far. Upright the
  // list says so, and its button loads more accounts rather than promising more rows of the grade (#777 A-9).
  // Status is the server's, so only Grade narrows the loaded pages.
  const gradeOn = [filters.value.grade ?? []].flat().length > 0
  const partial = gradeOn && list.hasMore
  const partialNote = partial && (
    <span className="flex flex-col items-start gap-2">
      <span>{k('filteredLoadedNoTotal', { loaded: num(list.items.length) })}</span>
      <Button variant="secondary" size="sm" disabled={list.isFetchingNextPage} onClick={() => list.loadMore()}>
        {k('loadMore', { count: nextPage, n: num(nextPage) })}
      </Button>
    </span>
  )

  return (
    <>
      <OfflineBanner />
      <MobilePageFrame
        // The dock's Accounts (board F3).
        title={t('phoneLists.accounts.title')}
        chrome="root"
        titleDisplay="hidden"
        accessory={
          <ListToolbar
            listName={listName}
            search={query}
            onSearch={(q) => set({ q: q || undefined, sel: undefined })}
            minChars={MIN_SEARCH}
            focusSearch={focusSearch}
            chips={filters.chips}
            onRemoveChip={filters.remove}
            onOpenFilters={filters.openSheet}
          />
        }
      >
        {ways.length > 0 && (
          <div className="mb-1 flex flex-wrap gap-x-5">
            {ways.map((way) => (
              <a
                key={way.href}
                href={way.href}
                onClick={appLinkClick(way.href)}
                className="inline-flex min-h-11 items-center gap-1 text-phone-subhead font-medium text-[rgb(var(--tint-ink))]"
              >
                {way.label}
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </a>
            ))}
          </div>
        )}
        {state === 'empty' && (searching || filters.on) ? (
          <ListFilterEmpty listName={listName} onClear={() => set({ q: undefined, filters: undefined, grade: undefined, status: undefined, sel: undefined })} />
        ) : (
          <MobileCardList
            header={
              contract && !searching ? (
                <div className="flex flex-col gap-3">
                  <FollowUpViewToggle value={ranked ? 'late' : 'owes'} onChange={(v) => set({ chip: v, sel: undefined })} t={t} />
                  {header}
                </div>
              ) : (
                header
              )
            }
            aria-label={header || contract ? undefined : t('accountsList.title')}
            items={rows}
            getKey={(a) => a.id}
            state={state}
            empty={everyone ? { title: k('noAccounts') } : { title: k('nobodyOwes'), body: k('nobodyOwesBody') }}
            errorTitle={k('loadFailed')}
            onRetry={() => void list.refetch()}
            footer={partialNote || undefined}
            hasMore={list.hasMore && !partial}
            loadingMore={list.isFetchingNextPage}
            onLoadMore={list.loadMore}
            pageSize={nextPage}
            renderRow={(a) => {
              const row = accountRow(a)
              return (
                <MobileCardRow
                  leading={<RowInitials name={nameOf(a)} src={personPicture('student', a.studentId)} />}
                  {...cardSlots(spec.fields, row)}
                  href={spec.rowHref(row)}
                  onPress={() => void navigate({ to: '/accounts/$studentId', params: { studentId: a.studentId }, search: {} as never })}
                />
              )
            }}
          />
        )}
      </MobilePageFrame>
      {remind && (
        <RemindDialog
          studentName={remind.name}
          family={remind.account.familyName ?? remind.contact?.name ?? remind.name}
          amount={formatWhole(remind.owed)}
          oldestDue={remind.account.oldestDueDate ? dayLabel(remind.account.oldestDueDate, calendarKind(settings.calendarSystem), lang) : undefined}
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
          money={formatWhole}
          onSave={async (v) => {
            await notes.mutateAsync({ kind: 'promise', studentId: promise.account.studentId, amount: v.amount, promisedDate: v.promisedDate, ...(v.text ? { text: v.text } : {}) })
            setPromise(null)
          }}
          onClose={() => setPromise(null)}
        />
      )}
      <FilterSheet
        open={filters.open}
        onClose={filters.closeSheet}
        sections={filters.sections}
        value={filters.value}
        onApply={filters.apply}
        // Counted on the loaded pages. With more to load, the button says "Show N loaded" (#777 A-9).
        resultCount={(draft) => filters.filter(list.items, draft).length}
        resultLabel={list.hasMore ? (n) => k('showLoaded', { count: n, n: num(n) }) : undefined}
      />
    </>
  )
}
