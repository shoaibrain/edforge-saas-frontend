/**
 * Invoices on a phone (#717 A3, M3): what is still owed, search, then a row
 * per invoice with the balance and how late it is (amber under 60 days, red
 * from 60), the latest first. The year's invoices as desktop reads them,
 * ordered by the same `buildInvoicesView`, 25 rows at a time. A row opens the
 * invoice it shows (S13-18, W4-9), as the desktop row does; the account is a
 * tap away from there. Repeats stay on desktop: there they mean duplicate copies.
 *
 * It is the one data view (#756 §6.5): a root page, the toolbar,
 * Status (Issued, Draft, Overdue, Late more than 30 days, Paid) and Month
 * in the sheet over the year's loaded invoices (so the count is the rows it
 * then shows), chips, and the honest filtered-empty state. The month picker
 * and All / Late / Paid became the sheet's Month and Status; older links
 * (Late, Drafts) and the overview's Needs you rows open as chips.
 * An overdue invoice's amount is in danger ink (#765, boards F1 and
 * F3): the invoice knows its due date, so the whole balance is overdue.
 *
 * NET-3 / UI-10 (#752): the year's invoices arrive one server page at a time.
 * The first page shows as soon as it lands; "Show more" shows the next 25
 * loaded rows and reads the next cursor page when those run short. While
 * pages are left, the summary, the filter counts and the filtered list say
 * they count the invoices loaded so far, as Accounts does.
 *
 * S4-08 (L-19): a search goes to the list API's `search` filter, over every
 * invoice of the year, not only the loaded pages.
 *
 * S8-04: rows are the Invoices ListSpec's card slots, the same fields the
 * desktop table reads. The summary line keeps saying what it covers (L-19);
 * the phone makes none of the desktop's reads (no dashboard summary).
 */
import { navigateApp } from '@edforge/config/school-context-channel'
import { useIsSchoolAccountant } from '@edforge/abac'
import { useMemo, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import {
  Button,
  FilterSheet,
  ListFilterEmpty,
  ListToolbar,
  MobileCardList,
  MobileCardRow,
  MobilePageFrame,
  OfflineBanner,
  RowInitials,
  cardSlots,
  cn,
  decodeFilters,
  encodeFilters,
  lateLabel,
  useListFilters,
} from '@edforge/ui'
import { personPicture } from '@edforge/ui/avatar'
import { YEAR_INVOICE_PAGE, useAcademicYears, useFeeStructures, useInvoicesInfinite } from '@edforge/finance-services'
import type { Invoice } from '@edforge/types'
import { useCurrency } from '@edforge/types/use-currency'
import { useFinanceSettings, useFinanceSettingsReady } from '../../../../layouts/FinanceLayout'
import { useSchoolToday } from '../../../../hooks/useSchoolToday'
import { useYearLabel } from '../../../../hooks/useYearLabel'
import { useLocalNumbers } from '../../../../hooks/useLocalNumbers'
import { calendarKind, dayLabel, daysPastDue, figuresByMonth, isLate, monthName, withPageReset, yearMonths, type InvoicesSearch } from '../../../../lib/finance'
import { INVOICE_LEGACY_CLEARED, invoiceFilters, invoiceGroups } from '../../../../lib/phone-list-filters'
import { buildInvoicesView, gradeOf, invoiceSignals, onceFeeIds } from '../../../../components/billing/invoices-month/invoice-view'
import { invoicesListSpec } from '../../../../components/billing/invoices-month/invoices-list-spec'
import { gradeLabelOf } from '../../../../components/billing/generate-invoice/labels'
import { lateText } from '../../../../components/shared/late-tone'
import { ReadFailed } from '../../../../components/shared/ReadFailed'

const PAGE = 25
/** Rows a server page brings (the hook's page size). */
const YEAR_PAGE = YEAR_INVOICE_PAGE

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
  // Invoices is a Finance place for a leader but not for the accountant: Today opens it
  // pushed, so their page goes back to Today, as their dock does (#777 QA A-2).
  const pushedFromToday = useIsSchoolAccountant(schoolId)

  const set = (patch: Partial<InvoicesSearch>) =>
    void navigate({ to: '/invoices', search: (prev: Record<string, unknown>) => ({ ...prev, ...withPageReset(patch) }), replace: true })

  const yearsQuery = useAcademicYears(schoolId)
  const years = useMemo(() => yearsQuery.data ?? [], [yearsQuery.data])
  const year = years.find((y) => y.yearId === search.year) ?? years.find((y) => y.isCurrent) ?? years[0]
  const query = search.q?.trim() ?? ''
  const list = useInvoicesInfinite(schoolId, { academicYear: year?.name, ...(query.length >= 2 && { search: query }) }, { limit: YEAR_PAGE, enabled: !!year?.name })
  const invoices = list.items as Invoice[]
  // More cursor pages to read: every count below is of the loaded invoices.
  const more = list.hasMore
  const months = useMemo(() => (year ? yearMonths(year.startDate, calendar) : []), [year, calendar])
  // A To do flag the desktop's Needs you or a shared link opens (S3-12): the same repeat rule as the
  // desktop list, with the same once-a-year fees. The fee catalog is read only for "extra copies".
  const flag = search.flag === 'same_fee' || search.flag === 'test' ? search.flag : undefined
  const structures = useFeeStructures(flag === 'same_fee' ? schoolId : '')
  const onceFees = useMemo(() => onceFeeIds(structures.data, schoolToday), [structures.data, schoolToday])
  const signals = useMemo(() => invoiceSignals(invoices, onceFees), [invoices, onceFees])
  // The whole year, latest first: Status and Month are the sheet's now.
  const view = useMemo(
    () => buildInvoicesView({ invoices, months, search: { year: search.year, q: list.isSettling ? undefined : search.q, month: 'all', ...(flag ? { flag } : {}) }, view: 'due', calendar, schoolToday, signals }),
    [invoices, months, search.year, search.q, list.isSettling, flag, calendar, schoolToday, signals],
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
  const leftLoaded = Math.max(0, rows.length - limit)
  const showMore = () => {
    // Read the next server page when the loaded rows will not fill the next 25.
    if (more && leftLoaded < PAGE) list.loadMore()
    setLimit((n) => n + PAGE)
  }

  const yearName = year ? labelOf(year) : ''
  const figures = figuresByMonth(rows, 'due', calendar).all
  const narrowed = !!search.q || filters.on || !!flag
  const flagChips = flag ? [{ id: 'flag', label: k(`flags.${flag}`) }] : []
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
        {/* An overdue amount is in danger ink, as on the desktop (S13-03, audit §10.3). */}
        <span className={cn('block', days > 0 && 'text-[rgb(var(--state-danger-fg))]')}>{formatWhole(inv.amountDue)}</span>
        {days > 0 && <span className={cn('block text-sm', lateText(days))}>{lateLabel(days, (key, o) => t(key, vals(o)), 'invoicesMonth.table.daysLate')}</span>}
      </span>
    )
  }

  const listState = list.error && invoices.length === 0 ? 'error' : list.isLoading || !settingsReady || !year || (flag === 'same_fee' && structures.isLoading) ? 'loading' : rows.length === 0 && !more ? 'empty' : 'ready'
  // The line names the year it counts: Accounts' figure spans every year and earlier dues, so the two differ (#777 QA 6b).
  // With pages still to read it says the figures are of the invoices loaded so far.
  const summaryKey = 'summaryYear' + (more ? 'Loaded' : '')
  const summaryText = k(summaryKey, { count: rows.length, amount: formatShort(figures.owed), year: yearName })
  // The filters work on the loaded pages: say so, and offer the next page (as Accounts does, #777 A-9).
  const partial = narrowed && more
  const partialNote = partial && (
    <span className="flex flex-col items-start gap-2">
      <span>{k('filteredLoaded', { loaded: invoices.length })}</span>
      <Button variant="secondary" size="sm" disabled={list.isFetchingNextPage} onClick={() => list.loadMore()}>
        {k('loadMore', { count: YEAR_PAGE })}
      </Button>
    </span>
  )
  const summary = listState === 'ready' ? <span className="text-[rgb(var(--text-secondary))]">{summaryText}</span> : null
  const spec = invoicesListSpec({
    t,
    money: formatWhole,
    calendar,
    lang,
    schoolToday,
    gradeLabel: (code) => (code ? gradeLabelOf(code, t) : ''),
    signals,
    onOpen: () => {},
    phoneLine: (inv) => {
      const grade = gradeOf(inv)
      // The due date takes its own line: after the number and grade a phone cuts it off, above all in Nepali.
      return (
        <>
          <span className="block truncate">{[inv.invoiceNumber, grade ? gradeLabelOf(grade, t) : ''].filter(Boolean).join(' · ')}</span>
          {inv.dueDate && <span className="block truncate">{k('due', { date: dayLabel(inv.dueDate, calendar, lang) })}</span>}
        </>
      )
    },
    phoneBalance: balance,
    empty: t('invoicesMonth.empty.month', { month: yearName }),
  })

  return (
    <>
      <OfflineBanner />
      <MobilePageFrame
        chrome={pushedFromToday ? 'pushed' : 'root'}
        title={t('invoices.title')}
        back={
          pushedFromToday
            ? { label: k('backToday'), href: '/home', onPress: () => navigateApp('/home') }
            : { label: k('back'), href: '/finance', onPress: () => void navigate({ to: '/' }) }
        }
        accessory={
          <ListToolbar
            listName={listName}
            search={search.q ?? ''}
            onSearch={(q) => set({ q: q || undefined, sel: undefined })}
            chips={[...flagChips, ...filters.chips]}
            onRemoveChip={(id) => (id === 'flag' ? set({ flag: undefined }) : filters.remove(id))}
            onOpenFilters={filters.openSheet}
          />
        }
        state={yearsQuery.isError ? 'error' : 'ready'}
        errorTitle={k('yearsFailed')}
        onRetry={() => void yearsQuery.refetch()}
      >
        {summary && <p className="m-0 -mb-3 px-4 text-sm">{summary}</p>}
        <ReadFailed reads={[structures]} title={t('loadFailed.repeats')} />
        {listState === 'empty' && narrowed ? (
          <ListFilterEmpty listName={listName} onClear={() => set({ ...INVOICE_LEGACY_CLEARED, q: undefined, filters: undefined, sel: undefined })} />
        ) : (
          <MobileCardList
            items={shown}
            getKey={(inv) => inv.id}
            aria-label={t('invoices.title')}
            state={listState}
            empty={spec.empty}
            errorTitle={t('invoicesMonth.error.title')}
            onRetry={() => void list.refetch()}
            footer={partialNote || undefined}
            hasMore={leftLoaded > 0 || (more && !partial)}
            loadingMore={list.isFetchingNextPage && leftLoaded === 0}
            onLoadMore={showMore}
            // The button names what it adds: the next 25, or fewer when fewer are left (#777 A-4).
            pageSize={!more ? Math.min(PAGE, leftLoaded) : PAGE}
            renderRow={(inv) => (
              <MobileCardRow
                leading={<RowInitials name={inv.studentName} src={personPicture('student', inv.studentId)} />}
                {...cardSlots(spec.fields, inv)}
                href={`/finance/invoices/${inv.id}`}
                onPress={() => void navigate({ to: '/invoices/$invoiceId', params: { invoiceId: inv.id } })}
              />
            )}
          />
        )}
      </MobilePageFrame>
      <FilterSheet
        open={filters.open}
        onClose={filters.closeSheet}
        sections={filters.sections}
        value={filters.value}
        onApply={filters.apply}
        // Counted on the loaded pages. With more to read, the button says "Show N loaded".
        resultCount={(draft) => filters.filter(view.rows, draft).length}
        resultLabel={more ? (n) => k('showLoaded', { count: n }) : undefined}
      />
    </>
  )
}
