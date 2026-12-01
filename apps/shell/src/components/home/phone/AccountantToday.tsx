/**
 * Accountant Today, counter first (#717 spec §10.4, CEO decision §10.7): find
 * the student, see what they owe, take the payment. Then the day's
 * collection, the latest payments (each reopens its receipt) and what to
 * follow up. The summary has no cash/bank split yet, so none is drawn.
 */
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Banknote, Clock, ReceiptText, TriangleAlert } from 'lucide-react'
import { Avatar, MobileCardList, MobileCardRow, Pressable, SearchBar } from '@edforge/ui'
import { getStudentAccounts, paymentKeys, usePaymentsSummary } from '@edforge/finance-services'
import { useCurrency } from '@edforge/types/use-currency'
import { formatGatewayLabel } from '@edforge/types'
import { formatSchoolTime, localDigits, schoolToday } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import { useFinanceSummary, useHomeAcademicYear, useHomeYearLabel, useShortMoney } from '../../../hooks/useHomeData'
import { useSettings } from '../../../lib/shell-context'
import { RowIcon, TodayPage, TodaySection } from './parts'
import { useGo, useNum } from './hooks'

const RESULTS = 6
const MIN_CHARS = 2

function useWholeMoney(): (amount: number) => string {
  const settings = useSettings()
  const { i18n } = useTranslation()
  const { formatWhole } = useCurrency(settings, { platformLanguage: i18n.language })
  return (amount: number) => localDigits(formatWhole(amount), i18n.language)
}

function CounterSearch({ schoolId }: { schoolId: string }) {
  const { t } = useTranslation('dashboard')
  const go = useGo()
  const money = useWholeMoney()
  const [query, setQuery] = useState('')
  const searching = query.length >= MIN_CHARS
  const results = useQuery({
    queryKey: [...paymentKeys.studentAccounts(schoolId), 'counter', query] as const,
    queryFn: () => getStudentAccounts(schoolId, { search: query, limit: RESULTS }),
    enabled: searching,
    staleTime: 30_000,
  })
  const items = results.data?.items ?? []
  const payHref = (studentId: string) => `/finance/payments/record?studentId=${encodeURIComponent(studentId)}`

  return (
    <div className="flex flex-col gap-3">
      <SearchBar value={query} onChange={setQuery} placeholder={t('phoneToday.accountant.search')} minChars={MIN_CHARS} />
      {searching && (
        <MobileCardList
          aria-label={t('phoneToday.accountant.results')}
          items={items}
          getKey={(a) => a.id}
          state={results.isLoading ? 'loading' : results.isError ? 'error' : items.length === 0 ? 'empty' : 'ready'}
          empty={{ title: t('phoneToday.accountant.noMatch', { query }) }}
          errorTitle={t('phoneToday.accountant.searchFailed')}
          onRetry={() => void results.refetch()}
          renderRow={(a) => {
            const name = a.studentFullName || a.studentName
            return (
              <MobileCardRow
                leading={<Avatar name={name} size="md" shape="circle" />}
                title={name}
                meta={a.gradeLevel ? t('phoneToday.accountant.grade', { grade: a.gradeLevel }) : undefined}
                trailing={
                  a.balance > 0 ? (
                    money(a.balance)
                  ) : (
                    <span className="text-sm text-[rgb(var(--state-success-fg))]">{t('phoneToday.accountant.paidUp')}</span>
                  )
                }
                href={payHref(a.studentId)}
                onPress={go(payHref(a.studentId))}
              />
            )
          }}
        />
      )}
    </div>
  )
}

/** Today's takings, school-wide: the total and how many payments. */
function CollectedToday({ schoolId }: { schoolId: string }) {
  const { t } = useTranslation('dashboard')
  const go = useGo()
  const num = useNum()
  const money = useWholeMoney()
  const settings = useSettings()
  const day = schoolToday(settings.timezone)
  const { data, isError } = usePaymentsSummary(schoolId, { from: day, to: day })
  const count = data ? data.completed.count + data.partiallyRefunded.count : 0

  return (
    <Pressable
      href="/finance/payments"
      onPress={go('/finance/payments')}
      className="flex items-center gap-3 rounded-xl bg-[rgb(var(--background-secondary))] p-4 text-[rgb(var(--text-primary))]"
    >
      <span aria-hidden="true" className="grid h-10 w-10 flex-none place-items-center rounded-xl bg-[rgb(var(--tint)/0.12)] text-[rgb(var(--tint-ink))]">
        <Banknote className="h-5 w-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm text-[rgb(var(--text-secondary))]">
          {data && count > 0
            ? `${t('phoneToday.accountant.collectedToday')} · ${t('phoneToday.accountant.payments', { count, n: num(count) })}`
            : t('phoneToday.accountant.collectedToday')}
        </span>
        <span className="block text-2xl font-bold leading-tight tabular-nums">
          {data ? money(data.netCollected) : isError ? t('phoneToday.unavailable') : '—'}
        </span>
        {data && count === 0 && <span className="block text-sm text-[rgb(var(--text-secondary))]">{t('phoneToday.accountant.noPaymentsYet')}</span>}
      </span>
    </Pressable>
  )
}

export function AccountantToday({ schoolId }: { schoolId: string }) {
  const { t, i18n } = useTranslation('dashboard')
  const go = useGo()
  const money = useWholeMoney()
  const short = useShortMoney()
  const settings = useSettings()
  const { data: year } = useHomeAcademicYear(schoolId)
  const yearLabel = useHomeYearLabel(year)
  const finance = useFinanceSummary(schoolId, year?.name)
  const recent = (finance.data?.recentPayments ?? []).filter((p) => p.status !== 'failed').slice(0, 5)

  return (
    <TodayPage>
      <CounterSearch schoolId={schoolId} />
      <CollectedToday schoolId={schoolId} />
      {recent.length > 0 && (
        <TodaySection title={t('phoneToday.accountant.justNow')}>
          <MobileCardList
            aria-label={t('phoneToday.accountant.justNow')}
            items={recent}
            getKey={(p) => p.id}
            state="ready"
            empty={{ title: t('phoneToday.accountant.noPaymentsYet') }}
            renderRow={(p) => {
              const href = `/finance/payments/${p.id}/receipt`
              const time = formatSchoolTime(p.paidAt ?? p.createdAt, { timeZone: settings.timezone, language: i18n.language })
              return (
                <MobileCardRow
                  leading={<RowIcon icon={ReceiptText} />}
                  title={money(p.amount)}
                  meta={[formatGatewayLabel(p.gateway), time, p.receiptNumber].filter(Boolean).join(' · ')}
                  href={href}
                  onPress={go(href)}
                />
              )
            }}
          />
        </TodaySection>
      )}
      {finance.data && (finance.data.outstanding > 0 || finance.data.year.overdue > 0) && (
        <TodaySection title={t('phoneToday.accountant.toFollowUp')}>
          <MobileCardList
            aria-label={t('phoneToday.accountant.toFollowUp')}
            items={[
              { id: 'owes', icon: Clock, label: t('phoneToday.school.owedNow'), amount: finance.data.outstanding, href: '/finance/accounts?chip=owes' },
              { id: 'late', icon: TriangleAlert, label: t('phoneToday.accountant.late'), amount: finance.data.year.overdue, href: '/finance/accounts?chip=late' },
            ].filter((row) => row.amount > 0)}
            getKey={(row) => row.id}
            state="ready"
            empty={{ title: t('phoneToday.accountant.toFollowUp') }}
            renderRow={(row) => (
              <MobileCardRow leading={<RowIcon icon={row.icon} />} title={row.label} meta={t('homeV2.scope.thisSchoolYear', { year: yearLabel })} trailing={short(row.amount)} href={row.href} onPress={go(row.href)} />
            )}
          />
        </TodaySection>
      )}
    </TodayPage>
  )
}
