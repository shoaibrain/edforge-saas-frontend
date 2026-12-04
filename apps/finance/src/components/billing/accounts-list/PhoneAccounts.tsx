/**
 * Student accounts on a phone, the counter's front door (#717 spec §5.2): the
 * server searches every account by name or student number; with no search,
 * the students who owe, paged by the server. Two reads: the summary and the
 * first page. Owing is not an error, so amounts are not red; lateness shows
 * on the account.
 */
import { useMemo, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { Avatar, FilterSheet, MobileCardList, MobileCardRow, MobilePageFrame, OfflineBanner, SearchBar } from '@edforge/ui'
import { useStudentAccountSummary, useStudentAccountsInfinite } from '@edforge/finance-services'
import { useCurrency } from '@edforge/types/use-currency'
import type { StudentAccount } from '@edforge/types'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import type { AccountsSearch } from '../../../lib/finance'
import { gradeLabelOf } from '../generate-invoice/labels'

type Who = 'owes' | 'all'
/** Pre-primary grades first, in school order, then numbered grades in order. */
const PRE = ['PG', 'NUR', 'ECD', 'LKG', 'UKG', 'PPC', 'PK', 'K']
const gradeRank = (g: string) => {
  const pre = PRE.indexOf(g.toUpperCase())
  if (pre >= 0) return pre
  return /^\d+$/.test(g) ? 100 + Number(g) : 1000
}
const byGrade = (a: string, b: string) => gradeRank(a) - gradeRank(b) || a.localeCompare(b)
type Sort = 'balance' | 'name'
const MIN_SEARCH = 2
const PAGE = 50

export function PhoneAccounts({ schoolId, search }: { schoolId: string; search: AccountsSearch }) {
  const { t, i18n } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`accountsList.phone.${key}`, o)
  const navigate = useNavigate()
  const settings = useFinanceSettings()
  const { formatWhole } = useCurrency(settings, { platformLanguage: i18n.language })
  const [query, setQuery] = useState(search.q?.trim() ?? '')
  const [who, setWho] = useState<Who>(search.chip === 'all' || search.chip === 'clear' ? 'all' : 'owes')
  const [grade, setGrade] = useState('')
  const [sort, setSort] = useState<Sort>('balance')
  const [filtersOpen, setFiltersOpen] = useState(false)
  const searching = query.length >= MIN_SEARCH
  const list = useStudentAccountsInfinite(schoolId, searching ? { search: query } : who === 'owes' ? { hasOutstandingBalance: true } : {})
  const summary = useStudentAccountSummary(schoolId).data
  const nameOf = (a: StudentAccount) => a.studentFullName || a.studentName
  const grades = useMemo(() => [...new Set(list.items.map((a) => a.gradeLevel).filter((g): g is string => !!g))].sort(byGrade), [list.items])
  const rows = useMemo(() => {
    const kept = grade ? list.items.filter((a) => a.gradeLevel === grade) : list.items
    return [...kept].sort((a, b) => (sort === 'name' ? nameOf(a).localeCompare(nameOf(b)) : b.balance - a.balance))
  }, [list.items, grade, sort])

  const balanceOf = (a: StudentAccount) =>
    a.balance > 0 ? (
      formatWhole(a.balance)
    ) : a.balance < 0 ? (
      <span className="text-sm text-[rgb(var(--state-success-fg))]">{k('inCredit', { amount: formatWhole(-a.balance) })}</span>
    ) : (
      <span className="text-sm font-normal text-[rgb(var(--text-secondary))]">{k('paidUp')}</span>
    )

  const header = searching || grade ? undefined : summary && who === 'owes' ? k('owedBy', { amount: formatWhole(Math.round(summary.totalOutstanding)), count: summary.accountsWithBalance }) : who === 'all' ? k('everyone') : undefined

  return (
    <>
      <OfflineBanner />
      <MobilePageFrame
        title={t('accountsList.title')}
        titleDisplay="hidden"
        accessory={<SearchBar value={query} onChange={setQuery} placeholder={k('search')} minChars={MIN_SEARCH} filterCount={(who === 'all' ? 1 : 0) + (grade ? 1 : 0) + (sort === 'name' ? 1 : 0)} onOpenFilters={() => setFiltersOpen(true)} />}
      >
        <MobileCardList
          header={header}
          aria-label={header ? undefined : t('accountsList.title')}
          items={rows}
          getKey={(a) => a.id}
          state={list.isLoading ? 'loading' : list.error ? 'error' : rows.length === 0 && !list.hasMore ? 'empty' : 'ready'}
          empty={searching ? { title: k('noMatch', { query }) } : who === 'owes' ? { title: k('nobodyOwes'), body: k('nobodyOwesBody') } : { title: k('noAccounts') }}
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
                leading={<Avatar name={name} size="md" className="ring-0" />}
                title={name}
                meta={a.gradeLevel ? gradeLabelOf(a.gradeLevel, t) : undefined}
                trailing={balanceOf(a)}
                href={href}
                onPress={() => void navigate({ to: '/accounts/$studentId', params: { studentId: a.studentId }, search: {} as never })}
              />
            )
          }}
        />
      </MobilePageFrame>
      <FilterSheet
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        sections={[
          {
            id: 'who',
            label: k('who'),
            type: 'single',
            options: [
              { value: 'owes', label: k('owes') },
              { value: 'all', label: k('all') },
            ],
          },
          ...(grades.length > 1
            ? [{ id: 'grade', label: k('grade'), type: 'single' as const, options: [{ value: '', label: k('allGrades') }, ...grades.map((g) => ({ value: g, label: gradeLabelOf(g, t) }))] }]
            : []),
          {
            id: 'sort',
            label: k('sort'),
            type: 'single',
            options: [
              { value: 'balance', label: k('sortBalance') },
              { value: 'name', label: k('sortName') },
            ],
          },
        ]}
        value={{ who, grade, sort }}
        resetValue={{ who: 'owes', grade: '', sort: 'balance' }}
        onApply={(next) => {
          setWho(next.who === 'all' ? 'all' : 'owes')
          setGrade(typeof next.grade === 'string' ? next.grade : '')
          setSort(next.sort === 'name' ? 'name' : 'balance')
          setFiltersOpen(false)
        }}
      />
    </>
  )
}
