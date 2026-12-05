/**
 * Invoices on a phone (#717 A3, M3): what is still owed, search, then a row
 * per invoice with the balance and how late it is (amber under 60 days, red
 * from 60), the latest first. The year's invoices as desktop reads them,
 * ordered by the same `buildInvoicesView`, 25 rows at a time. A row opens the
 * student's account: invoice detail has no phone layout yet. Repeats stay on
 * desktop: there they mean duplicate copies.
 *
 * It is the one data view (#756 §6.5): a root page upright, the toolbar,
 * Status (Issued, Draft, Overdue, Overdue more than 30 days, Paid) and Month
 * in the sheet over the year's loaded invoices (so the count is the rows it
 * then shows), chips, and the honest filtered-empty state. The month picker
 * and All / Late / Paid became the sheet's Month and Status; older links
 * (Late, Drafts) and the overview's Needs you rows open as chips.
 * Upright, an overdue invoice's amount is in danger ink (#765, boards F1 and
 * F3): the invoice knows its due date, so the whole balance is overdue.
 */
import { carryName } from '@edforge/config/carried-name'
import { navigateApp } from '@edforge/config/school-context-channel'
import { useIsSchoolAccountant } from '@edforge/abac'
import { useMemo, useState } from 'react'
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
  cn,
  decodeFilters,
  encodeFilters,
  lateLabel,
  useIsPhonePortrait,
  useListFilters,
} from '@edforge/ui'
import { useAcademicYears, useYearInvoices } from '@edforge/finance-services'
import type { Invoice } from '@edforge/types'
import { useCurrency } from '@edforge/types/use-currency'
import { useFinanceSettings, useFinanceSettingsReady } from '../../../../layouts/FinanceLayout'
import { useSchoolToday } from '../../../../hooks/useSchoolToday'
import { useYearLabel } from '../../../../hooks/useYearLabel'
import { useLocalNumbers } from '../../../../hooks/useLocalNumbers'
import { calendarKind, dayLabel, daysPastDue, figuresByMonth, isLate, monthName, withPageReset, yearMonths, type InvoicesSearch } from '../../../../lib/finance'
import { INVOICE_LEGACY_CLEARED, invoiceFilters, invoiceGroups } from '../../../../lib/phone-list-filters'
import { buildInvoicesView, gradeOf, invoiceSignals } from '../../../../components/billing/invoices-month/invoice-view'
import { gradeLabelOf } from '../../../../components/billing/generate-invoice/labels'
import { lateText } from '../../../../components/shared/late-tone'

const PAGE = 25
const NO_FEES: ReadonlySet<string> = new Set()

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
  const portrait = useIsPhonePortrait()
  // Upright, Invoices is a Finance place for a leader but not for the accountant: Today opens it
  // pushed, so their page goes back to Today, as their dock does (#777 QA A-2).
  const pushedFromToday = useIsSchoolAccountant(schoolId) && portrait

  const set = (patch: Partial<InvoicesSearch>) =>
    void navigate({ to: '/invoices', search: (prev: Record<string, unknown>) => ({ ...prev, ...withPageReset(patch) }), replace: true })

  const yearsQuery = useAcademicYears(schoolId)
  const years = useMemo(() => yearsQuery.data ?? [], [yearsQuery.data])
  const year = years.find((y) => y.yearId === search.year) ?? years.find((y) => y.isCurrent) ?? years[0]
  const invoicesQuery = useYearInvoices(schoolId, year?.name)
  const invoices: Invoice[] = useMemo(() => invoicesQuery.data ?? [], [invoicesQuery.data])
  const months = useMemo(() => (year ? yearMonths(year.startDate, calendar) : []), [year, calendar])
  const signals = useMemo(() => invoiceSignals(invoices, NO_FEES), [invoices])
  // The whole year, latest first: Status and Month are the sheet's now.
  const view = useMemo(
    () => buildInvoicesView({ invoices, months, search: { year: search.year, q: search.q, month: 'all' }, view: 'due', calendar, schoolToday, signals }),
    [invoices, months, search.year, search.q, calendar, schoolToday, signals],
  )
  const value = useMemo(() => invoiceFilters(search, decodeFilters(search.filters)), [search])
  const groups = useMemo(
    () => invoiceGroups(t, { invoices: view.rows, months, calendar, today: schoolToday, monthLabel: (m) => `${monthName(m, calendar, lang)} ${num(m.year)}`, value }),
    [t, view.rows, months, calendar, schoolToday, lang, num, value],
  )
  const filters = useListFilters(groups, value, (next) => set({ ...INVOICE_LEGACY_CLEARED, filters: encodeFilters(next), sel: undefined }))
  const rows = filters.filter(view.rows)

  const scope = `${search.q ?? ''}|${encodeFilters(filters.value) ?? ''}|${search.year ?? ''}`
  const [limit, setLimit] = useState(PAGE)
  const [shownScope, setShownScope] = useState(scope)
  if (scope !== shownScope) {
    setShownScope(scope)
    setLimit(PAGE)
  }
  const shown = rows.slice(0, limit)

  const yearName = year ? labelOf(year) : ''
  const figures = figuresByMonth(rows, 'due', calendar).all
  const narrowed = !!search.q || filters.on
  const listName = t('phoneLists.invoices.list')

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
        {/* Upright an overdue amount is in danger ink, as on F1 and F3; on its side the lateness alone carries the colour. */}
        <span className={cn('block', portrait && days > 0 && 'text-[rgb(var(--state-danger-fg))]')}>{formatWhole(inv.amountDue)}</span>
        {days > 0 && <span className={cn('block text-sm', lateText(days))}>{lateLabel(days, (key, o) => t(key, vals(o)), 'invoicesMonth.table.daysLate')}</span>}
      </span>
    )
  }

  const listState = invoicesQuery.isError ? 'error' : invoicesQuery.isLoading || !settingsReady || !year ? 'loading' : rows.length === 0 ? 'empty' : 'ready'
  // Upright the line names the year it counts: Accounts' figure spans every year and earlier dues, so the two differ (#777 QA 6b).
  const summaryText = portrait ? k('summaryYear', { count: rows.length, amount: formatShort(figures.owed), year: yearName }) : k('summary', { count: rows.length, amount: formatShort(figures.owed) })
  const summary = listState === 'ready' ? <span className="text-[rgb(var(--text-secondary))]">{summaryText}</span> : null

  return (
    <>
      <OfflineBanner />
      <MobilePageFrame
        chrome={portrait && !pushedFromToday ? 'root' : 'pushed'}
        title={t('invoices.title')}
        back={
          pushedFromToday
            ? { label: k('backToday'), href: '/home', onPress: () => navigateApp('/home') }
            : { label: k('back'), href: '/finance', onPress: () => void navigate({ to: '/' }) }
        }
        subtitle={portrait ? undefined : summary}
        accessory={
          <ListToolbar
            listName={listName}
            search={search.q ?? ''}
            onSearch={(q) => set({ q: q || undefined, sel: undefined })}
            chips={filters.chips}
            onRemoveChip={filters.remove}
            onOpenFilters={filters.openSheet}
          />
        }
        state={yearsQuery.isError ? 'error' : 'ready'}
        errorTitle={k('yearsFailed')}
        onRetry={() => void yearsQuery.refetch()}
      >
        {portrait && summary && <p className="m-0 -mb-3 px-4 text-sm">{summary}</p>}
        {listState === 'empty' && narrowed ? (
          <ListFilterEmpty listName={listName} onClear={() => set({ ...INVOICE_LEGACY_CLEARED, q: undefined, filters: undefined, sel: undefined })} />
        ) : (
          <MobileCardList
            items={shown}
            getKey={(inv) => inv.id}
            aria-label={t('invoices.title')}
            state={listState}
            empty={{ title: t('invoicesMonth.empty.month', { month: yearName }) }}
            errorTitle={t('invoicesMonth.error.title')}
            onRetry={() => void invoicesQuery.refetch()}
            hasMore={rows.length > limit}
            onLoadMore={() => setLimit((n) => n + PAGE)}
            // Upright the button names what it adds: the next 25, or fewer when fewer are left (#777 A-4).
            pageSize={portrait ? Math.min(PAGE, rows.length - limit) : PAGE}
            renderRow={(inv) => {
              const grade = gradeOf(inv)
              const meta = [inv.invoiceNumber, grade ? gradeLabelOf(grade, t) : '', inv.dueDate ? k('due', { date: dayLabel(inv.dueDate, calendar, lang) }) : ''].filter(Boolean).join(' · ')
              return (
                <MobileCardRow
                  leading={<RowInitials name={inv.studentName} />}
                  title={inv.studentName}
                  meta={meta}
                  trailing={balance(inv)}
                  href={`/finance/accounts/${inv.studentId}`}
                  onPress={() => void navigate({ to: '/accounts/$studentId', params: { studentId: inv.studentId }, state: carryName(inv.studentName) })}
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
        resultCount={(draft) => filters.filter(view.rows, draft).length}
      />
    </>
  )
}
