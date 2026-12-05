/**
 * Student accounts on a phone, the counter's front door (#717 spec §5.2): the
 * server searches every account by name or student number; with no search,
 * the students who owe, paged by the server. Two reads: the summary and the
 * first page. Owing is not an error, so amounts are not red; lateness shows
 * on the account.
 *
 * It is the one data view (#756 §6.5): a root page upright, the toolbar, the
 * Grade filter over the loaded accounts, chips, and the honest
 * filtered-empty state. Overdue (more than 30 days, under 30 days) waits for
 * the account list to send an overdue age; Show and Sort by are gone with the
 * page's own sheet.
 *
 * Board F3 (#765) titles it Accounts, as the dock does. Its amounts are in
 * danger ink only once an account says how much of its balance is overdue:
 * the balance also holds what is not due yet, so it stays in primary ink.
 */
import { useMemo } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import {
  FilterSheet,
  ListFilterEmpty,
  ListToolbar,
  MobileCardList,
  MobileCardRow,
  MobilePageFrame,
  OfflineBanner,
  RowInitials,
  decodeFilters,
  encodeFilters,
  useIsPhonePortrait,
  useListFilters,
} from '@edforge/ui'
import { useStudentAccountSummary, useStudentAccountsInfinite } from '@edforge/finance-services'
import { useCurrency } from '@edforge/types/use-currency'
import type { StudentAccount } from '@edforge/types'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { withPageReset, type AccountsSearch } from '../../../lib/finance'
import { accountFilters, accountGroups } from '../../../lib/phone-list-filters'
import { gradeLabelOf } from '../generate-invoice/labels'

const MIN_SEARCH = 2
const PAGE = 50

export function PhoneAccounts({ schoolId, search }: { schoolId: string; search: AccountsSearch }) {
  const { t, i18n } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`accountsList.phone.${key}`, o)
  const navigate = useNavigate()
  const settings = useFinanceSettings()
  const portrait = useIsPhonePortrait()
  const { formatWhole } = useCurrency(settings, { platformLanguage: i18n.language })
  const set = (patch: Partial<AccountsSearch>) =>
    void navigate({ to: '/accounts', search: ((prev: Record<string, unknown>) => ({ ...prev, ...withPageReset(patch) })) as never, replace: true })
  const query = search.q?.trim() ?? ''
  // A link to everyone (the desktop's All or Paid up) widens the list; it narrows nothing.
  const everyone = search.chip === 'all' || search.chip === 'clear'
  const searching = query.length >= MIN_SEARCH
  const list = useStudentAccountsInfinite(schoolId, searching ? { search: query } : everyone ? {} : { hasOutstandingBalance: true })
  const summary = useStudentAccountSummary(schoolId).data
  const nameOf = (a: StudentAccount) => a.studentFullName || a.studentName
  const groups = useMemo(() => accountGroups(t, list.items, (g) => gradeLabelOf(g, t)), [t, list.items])
  const value = useMemo(() => accountFilters(search, decodeFilters(search.filters)), [search])
  const filters = useListFilters(groups, value, (next) => set({ filters: encodeFilters(next), grade: undefined, sel: undefined }))
  const rows = filters.filter(list.items).sort((a, b) => b.balance - a.balance)
  const listName = t('phoneLists.accounts.list')

  const balanceOf = (a: StudentAccount) =>
    a.balance > 0 ? (
      formatWhole(a.balance)
    ) : a.balance < 0 ? (
      <span className="text-sm text-[rgb(var(--state-success-fg))]">{k('inCredit', { amount: formatWhole(-a.balance) })}</span>
    ) : (
      <span className="text-sm font-normal text-[rgb(var(--text-secondary))]">{k('paidUp')}</span>
    )

  // Upright it says the figure spans every year (earlier dues included), unlike Invoices' year (#777 QA 6b).
  const header = searching || filters.on ? undefined : summary && !everyone ? k(portrait ? 'owedByAll' : 'owedBy', { amount: formatWhole(Math.round(summary.totalOutstanding)), count: summary.accountsWithBalance }) : everyone ? k('everyone') : undefined
  const state = list.isLoading ? 'loading' : list.error ? 'error' : rows.length === 0 && !list.hasMore ? 'empty' : 'ready'

  return (
    <>
      <OfflineBanner />
      <MobilePageFrame
        // Upright it is the dock's Accounts (board F3); on its side it keeps its full name.
        title={portrait ? t('phoneLists.accounts.title') : t('accountsList.title')}
        chrome={portrait ? 'root' : undefined}
        titleDisplay="hidden"
        accessory={
          <ListToolbar
            listName={listName}
            search={query}
            onSearch={(q) => set({ q: q || undefined, sel: undefined })}
            minChars={MIN_SEARCH}
            chips={filters.chips}
            onRemoveChip={filters.remove}
            onOpenFilters={filters.openSheet}
          />
        }
      >
        {state === 'empty' && (searching || filters.on) ? (
          <ListFilterEmpty listName={listName} onClear={() => set({ q: undefined, filters: undefined, grade: undefined, sel: undefined })} />
        ) : (
          <MobileCardList
            header={header}
            aria-label={header ? undefined : t('accountsList.title')}
            items={rows}
            getKey={(a) => a.id}
            state={state}
            empty={everyone ? { title: k('noAccounts') } : { title: k('nobodyOwes'), body: k('nobodyOwesBody') }}
            errorTitle={k('loadFailed')}
            onRetry={() => void list.refetch()}
            hasMore={list.hasMore}
            loadingMore={list.isFetchingNextPage}
            onLoadMore={list.loadMore}
            pageSize={PAGE}
            renderRow={(a) => {
              const name = nameOf(a)
              const href = `/finance/accounts/${a.studentId}`
              return (
                <MobileCardRow
                  leading={<RowInitials name={name} />}
                  title={name}
                  meta={a.gradeLevel ? gradeLabelOf(a.gradeLevel, t) : undefined}
                  trailing={balanceOf(a)}
                  href={href}
                  onPress={() => void navigate({ to: '/accounts/$studentId', params: { studentId: a.studentId }, search: {} as never })}
                />
              )
            }}
          />
        )}
      </MobilePageFrame>
      <FilterSheet
        open={filters.open}
        onClose={filters.closeSheet}
        sections={filters.sections}
        value={filters.value}
        onApply={filters.apply}
        // Counted on the loaded pages: with more to load the count is not known, so the button says Apply.
        resultCount={(draft) => (list.hasMore ? undefined : filters.filter(list.items, draft).length)}
      />
    </>
  )
}
