/**
 * Invoices on a phone (#717 A3, M3): the month and what is still owed on
 * it, All / Late / Paid, search, then a row per invoice with the balance and
 * how late it is (amber under 60 days, red from 60). The year's invoices as
 * desktop reads them, counted by the same `buildInvoicesView`, 25 rows at a
 * time. A row opens the student's account: invoice detail has no phone
 * layout yet. Repeats stay on desktop: there they mean duplicate copies.
 */
import { carryName } from '@edforge/config/carried-name'
import { useMemo, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { Avatar, MobileCardList, MobileCardRow, MobilePageFrame, OfflineBanner, SearchBar, SegmentedControl, cn, lateLabel } from '@edforge/ui'
import { useAcademicYears, useYearInvoices } from '@edforge/finance-services'
import type { Invoice } from '@edforge/types'
import { useCurrency } from '@edforge/types/use-currency'
import { useFinanceSettings, useFinanceSettingsReady } from '../../../../layouts/FinanceLayout'
import { useSchoolToday } from '../../../../hooks/useSchoolToday'
import { useYearLabel } from '../../../../hooks/useYearLabel'
import { useLocalNumbers } from '../../../../hooks/useLocalNumbers'
import { calendarKind, dayLabel, daysPastDue, isLate, monthKey, monthName, monthOf, withPageReset, yearMonths, type InvoicesSearch } from '../../../../lib/finance'
import { buildInvoicesView, gradeOf, invoiceSignals } from '../../../../components/billing/invoices-month/invoice-view'
import { gradeLabelOf } from '../../../../components/billing/generate-invoice/labels'
import { lateText } from '../../../../components/shared/late-tone'
import { PhoneMonthPicker } from '../../../../components/shared/PhoneMonthPicker'

const PAGE = 25
const NO_FEES: ReadonlySet<string> = new Set()
type Segment = 'all' | 'late' | 'paid'

export function PhoneInvoices({ schoolId, search }: { schoolId: string; search: InvoicesSearch }) {
  const { t, i18n } = useTranslation('payments')
  const { num, vals } = useLocalNumbers()
  const k = (key: string, o?: Record<string, unknown>) => t(`invoicesMonth.phone.${key}`, vals(o))
  const lang = i18n.language?.startsWith('ne') ? 'ne' : 'en'
  const navigate = useNavigate()
  const settings = useFinanceSettings()
  const settingsReady = useFinanceSettingsReady()
  const schoolToday = useSchoolToday()
  const calendar = calendarKind(settings.calendarSystem)
  const { formatWhole, formatShort } = useCurrency(settings, { platformLanguage: i18n.language })
  const { label: labelOf } = useYearLabel()

  const set = (patch: Partial<InvoicesSearch>) =>
    void navigate({ to: '/invoices', search: (prev: Record<string, unknown>) => ({ ...prev, ...withPageReset(patch) }), replace: true })

  const yearsQuery = useAcademicYears(schoolId)
  const years = useMemo(() => yearsQuery.data ?? [], [yearsQuery.data])
  const year = years.find((y) => y.yearId === search.year) ?? years.find((y) => y.isCurrent) ?? years[0]
  const invoicesQuery = useYearInvoices(schoolId, year?.name)
  const invoices: Invoice[] = useMemo(() => invoicesQuery.data ?? [], [invoicesQuery.data])
  const months = useMemo(() => (year ? yearMonths(year.startDate, calendar) : []), [year, calendar])
  const currentMonthKey = monthKey(monthOf(schoolToday, calendar))
  const effective: InvoicesSearch = useMemo(() => {
    if (search.flag) return { ...search, month: 'all' }
    if (search.month) return search
    return { ...search, month: months.some((m) => monthKey(m) === currentMonthKey) ? currentMonthKey : 'all' }
  }, [search, months, currentMonthKey])
  const signals = useMemo(() => invoiceSignals(invoices, NO_FEES), [invoices])
  const view = useMemo(
    () => buildInvoicesView({ invoices, months, search: effective, view: 'due', calendar, schoolToday, signals }),
    [invoices, months, effective, calendar, schoolToday, signals],
  )

  const segment: Segment = search.late ? 'late' : search.chip === 'paid' ? 'paid' : 'all'
  const pick = (next: Segment) => set({ late: next === 'late' ? true : undefined, chip: next === 'paid' ? 'paid' : undefined, status: undefined, sel: undefined })

  const scope = `${effective.month}|${search.q ?? ''}|${segment}|${search.flag ?? ''}|${search.year ?? ''}`
  const [limit, setLimit] = useState(PAGE)
  const [shownScope, setShownScope] = useState(scope)
  if (scope !== shownScope) {
    setShownScope(scope)
    setLimit(PAGE)
  }
  const shown = view.rows.slice(0, limit)

  const yearName = year ? labelOf(year) : ''
  const monthLabel = view.picked ? k('dueIn', { month: `${monthName(view.picked.month, calendar, lang)} ${num(view.picked.month.year)}` }) : k('allYear', { year: yearName })
  const monthOptions = [
    { value: 'all', label: k('allYear', { year: yearName }) },
    ...months.map((m) => ({ value: monthKey(m), label: `${monthName(m, calendar, lang)} ${num(m.year)}` })),
  ]
  const figures = view.picked?.figures ?? view.year
  const filtered = !!(search.q || search.late || search.chip || search.flag)
  const pickedName = view.picked ? monthName(view.picked.month, calendar, lang) : ''
  const later = !!view.picked && view.picked.key > currentMonthKey
  const emptyTitle = filtered
    ? t('invoicesMonth.empty.filters')
    : later
      ? t('invoicesMonth.empty.later', { month: pickedName })
      : t('invoicesMonth.empty.month', { month: pickedName || yearName })

  const balance = (inv: Invoice) => {
    if (inv.status === 'draft') {
      return (
        <span className="block text-end">
          <span className="block font-normal text-[rgb(var(--text-secondary))]">{formatWhole(inv.grandTotal)}</span>
          <span className="block text-sm font-normal text-[rgb(var(--text-tertiary))]">{t('invoicesMonth.table.notIssued')}</span>
        </span>
      )
    }
    if (inv.amountDue <= 0) return <span className="text-sm font-normal text-[rgb(var(--text-secondary))]">{t(`invoicesMonth.status.${inv.status}`)}</span>
    const days = isLate(inv, schoolToday) ? daysPastDue(inv.dueDate, schoolToday) : 0
    return (
      <span className="block text-end">
        <span className="block">{formatWhole(inv.amountDue)}</span>
        {days > 0 && <span className={cn('block text-sm', lateText(days))}>{lateLabel(days, (key, o) => t(key, vals(o)), 'invoicesMonth.table.daysLate')}</span>}
      </span>
    )
  }

  const listState = invoicesQuery.isError ? 'error' : invoicesQuery.isLoading || !settingsReady || !year ? 'loading' : view.rows.length === 0 ? 'empty' : 'ready'

  return (
    <>
      <OfflineBanner />
      <MobilePageFrame
        chrome="pushed"
        title={t('invoices.title')}
        back={{ label: k('back'), href: '/finance', onPress: () => void navigate({ to: '/' }) }}
        subtitle={
          <span className="flex flex-col items-start">
            {months.length > 0 && (
              <PhoneMonthPicker
                label={monthLabel}
                ariaLabel={k('changeMonth', { month: monthLabel })}
                title={t('invoicesMonth.toolbar.month')}
                options={monthOptions}
                value={effective.month ?? 'all'}
                onSelect={(month) => set({ month, flag: undefined, sel: undefined })}
              />
            )}
            {listState !== 'loading' && listState !== 'error' && (
              <span className="text-[rgb(var(--text-secondary))]">{k('summary', { count: figures.billedCount, amount: formatShort(figures.owed) })}</span>
            )}
          </span>
        }
        accessory={
          <div className="flex flex-col gap-2">
            <SegmentedControl
              aria-label={t('invoicesMonth.chips.label')}
              value={segment}
              onChange={(v) => pick(v as Segment)}
              className="w-full"
              tabs={[
                { id: 'all', label: t('invoicesMonth.chips.all') },
                { id: 'late', label: listState === 'ready' || listState === 'empty' ? k('late', { count: view.lateCount }) : t('invoicesMonth.chips.late') },
                { id: 'paid', label: t('invoicesMonth.chips.paid') },
              ]}
            />
            <SearchBar value={search.q ?? ''} onChange={(q) => set({ q: q || undefined, sel: undefined })} placeholder={k('search')} />
          </div>
        }
        state={yearsQuery.isError ? 'error' : 'ready'}
        errorTitle={k('yearsFailed')}
        onRetry={() => void yearsQuery.refetch()}
      >
        <MobileCardList
          items={shown}
          getKey={(inv) => inv.id}
          aria-label={t('invoices.title')}
          state={listState}
          empty={{ title: emptyTitle, action: filtered ? { label: t('invoicesMonth.empty.clear'), onPress: () => set({ q: undefined, late: undefined, chip: undefined, flag: undefined, status: undefined }) } : undefined }}
          errorTitle={t('invoicesMonth.error.title')}
          onRetry={() => void invoicesQuery.refetch()}
          hasMore={view.rows.length > limit}
          onLoadMore={() => setLimit((n) => n + PAGE)}
          pageSize={PAGE}
          renderRow={(inv) => {
            const grade = gradeOf(inv)
            const meta = [inv.invoiceNumber, grade ? gradeLabelOf(grade, t) : '', inv.dueDate ? k('due', { date: dayLabel(inv.dueDate, calendar, lang) }) : ''].filter(Boolean).join(' · ')
            return (
              <MobileCardRow
                leading={<Avatar name={inv.studentName} size="md" className="ring-0" />}
                title={inv.studentName}
                meta={meta}
                trailing={balance(inv)}
                href={`/finance/accounts/${inv.studentId}`}
                onPress={() => void navigate({ to: '/accounts/$studentId', params: { studentId: inv.studentId }, state: carryName(inv.studentName) })}
              />
            )
          }}
        />
      </MobilePageFrame>
    </>
  )
}
