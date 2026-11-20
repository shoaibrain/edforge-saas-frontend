/**
 * Invoices: the school's money year, month by month.
 *
 * One band (year, Due or Issued, the twelve months, Due in the month, Late
 * across the school, the year's to-do flags), then the toolbar, the status
 * chips and the list. Every number comes from the year's invoices through
 * `lib/finance`; the URL holds the view. Route: /finance/invoices.
 */
import { useMemo } from 'react'
import { toast } from 'sonner'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { InlineAlert } from '@edforge/ui'
import {
  useAcademicYears,
  useExportInvoicesCsv,
  useGradingPeriods,
  useInvoicesInfinite,
  useYearInvoices,
} from '@edforge/finance-services'
import type { Invoice } from '@edforge/types'
import { useCurrency } from '@edforge/types/use-currency'
import { useAppStore } from '../../../stores/app.store'
import { useFinanceSettings, useFinanceSettingsReady } from '../../../layouts/FinanceLayout'
import { useSchoolToday } from '../../../hooks/useSchoolToday'
import { useSchoolGradeOptions } from '../../../hooks/useSchoolGradeOptions'
import { backendPending } from '../../../lib/backend-pending'
import { calendarKind, monthKey, monthName, monthOf, termsOf, yearMonths, type InvoicesSearch } from '../../../lib/finance'
import { InvoicesBand } from '../../../components/billing/invoices-month/InvoicesBand'
import { InvoicesToolbar } from '../../../components/billing/invoices-month/InvoicesToolbar'
import { InvoicesList } from '../../../components/billing/invoices-month/InvoicesList'
import { buildInvoicesView, invoiceSignals } from '../../../components/billing/invoices-month/invoice-view'

export default function InvoicesPage() {
  const { t, i18n } = useTranslation('payments')
  const k = (key: string, opts?: Record<string, unknown>) => t(`invoicesMonth.${key}`, opts)
  const lang = i18n.language?.startsWith('ne') ? 'ne' : 'en'
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as InvoicesSearch
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? ''
  const settings = useFinanceSettings()
  const settingsReady = useFinanceSettingsReady()
  const schoolToday = useSchoolToday()
  const { formatWhole, formatCompact } = useCurrency(settings, { platformLanguage: i18n.language })
  const calendar = calendarKind(settings.calendarSystem)

  const set = (patch: Partial<InvoicesSearch>) =>
    void navigate({ to: '/invoices', search: (prev: Record<string, unknown>) => ({ ...prev, ...patch }), replace: true })

  const yearsQuery = useAcademicYears(schoolId)
  const years = yearsQuery.data ?? []
  const year = years.find((y) => y.yearId === search.year) ?? years.find((y) => y.isCurrent) ?? years[0]
  const yearsOptions = years.map((y) => ({ yearId: y.yearId, name: y.name, isCurrent: y.isCurrent }))

  const invoicesQuery = useYearInvoices(schoolId, year?.name)
  // Never paint amounts in the fallback currency while settings resolve, nor a
  // total while the year is still loading: a placeholder is never short.
  const ready = settingsReady && (!invoicesQuery.isLoading || !!search.agreementChainId)
  const money = (amount: number) => (ready ? formatWhole(amount) : '—')
  const short = (amount: number) => (ready ? formatCompact(amount) : '—')
  const agreementQuery = useInvoicesInfinite(schoolId, search.agreementChainId ? { agreementChainId: search.agreementChainId } : undefined, {
    enabled: !!search.agreementChainId,
  })
  const termsQuery = useGradingPeriods(schoolId, year?.yearId)
  const { options: gradeChoices } = useSchoolGradeOptions(schoolId || null)
  const exportCsv = useExportInvoicesCsv()

  const allInvoices: Invoice[] = useMemo(
    () => (search.agreementChainId ? (agreementQuery.items as Invoice[]) : (invoicesQuery.data ?? [])),
    [search.agreementChainId, agreementQuery.items, invoicesQuery.data],
  )
  const months = useMemo(() => (year ? yearMonths(year.startDate, calendar) : []), [year, calendar])
  const currentMonthKey = monthKey(monthOf(schoolToday, calendar))
  const effective: InvoicesSearch = useMemo(() => {
    if (search.month) return search
    const inYear = months.some((m) => monthKey(m) === currentMonthKey)
    return { ...search, month: inYear ? currentMonthKey : 'all' }
  }, [search, months, currentMonthKey])
  const by = effective.by ?? 'due'
  const signals = useMemo(() => invoiceSignals(allInvoices), [allInvoices])
  const view = useMemo(
    () => buildInvoicesView({ invoices: allInvoices, months, search: effective, view: by, calendar, schoolToday, signals }),
    [allInvoices, months, effective, by, calendar, schoolToday, signals],
  )

  const monthOptions = [
    { value: 'all', label: k('toolbar.allYear') },
    ...months.map((m) => ({ value: monthKey(m), label: `${monthName(m, calendar, lang)} ${m.year}` })),
  ]
  const gradeName = new Map(gradeChoices.filter((g) => g.value).map((g) => [g.value, g.label]))
  const gradeLabel = (code: string | undefined) => (code ? (gradeName.get(code) ?? code) : '')
  const gradeOptions = gradeChoices.map((g) => ({ value: g.value, label: g.value ? g.label : k('toolbar.all') }))
  const termOptions = [{ value: '', label: k('toolbar.all') }, ...termsOf(termsQuery.data ?? []).map((term) => ({ value: term.name, label: term.name }))]

  const pickedName = view.picked ? monthName(view.picked.month, calendar, lang) : ''
  const showing = view.picked ? k(by === 'due' ? 'showing.due' : 'showing.issued', { month: pickedName }) : k('showing.year', { year: year?.name ?? '' })
  const filtered = !!(search.q || search.grade || search.term || search.chip || search.late || search.flag || search.status)
  const later = !!view.picked && view.picked.key > currentMonthKey
  const emptyText = filtered ? k('empty.filters') : later ? k('empty.later', { month: pickedName }) : k('empty.month', { month: pickedName || (year?.name ?? '') })

  const openInvoice = (inv: Invoice) => void navigate({ to: '/invoices/$invoiceId', params: { invoiceId: inv.id } })

  if (!yearsQuery.isLoading && years.length === 0) {
    return (
      <div className="p-6">
        <h1 className="sr-only">{t('invoices.title')}</h1>
        <InlineAlert variant="info">{k('noYear')}</InlineAlert>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-5 p-6">
      <h1 className="sr-only">{t('invoices.title')}</h1>

      {search.agreementChainId && (
        <InlineAlert variant="info">
          <span className="flex flex-wrap items-center gap-3">
            {k('agreement.only', { title: search.agreementTitle ?? search.agreementChainId })}
            <button type="button" className="font-semibold underline" onClick={() => set({ agreementChainId: undefined, agreementTitle: undefined })}>
              {k('agreement.clear')}
            </button>
          </span>
        </InlineAlert>
      )}

      {invoicesQuery.isError && !search.agreementChainId ? (
        <div role="alert" className="rounded-2xl border border-[rgb(var(--state-danger-border))] bg-[rgb(var(--state-danger-bg)/0.14)] px-5 py-4 text-sm">
          <p className="font-semibold text-[rgb(var(--text-primary))]">{k('error.title')}</p>
          <p className="mt-1 text-[rgb(var(--text-secondary))]">{k('error.body')}</p>
          <button type="button" className="mt-3 font-semibold text-[rgb(var(--crayon-teal-ink))] hover:underline" onClick={() => void invoicesQuery.refetch()}>
            {k('error.retry')}
          </button>
        </div>
      ) : (
        <>
          <InvoicesBand
            view={view}
            years={yearsOptions}
            yearId={year?.yearId ?? ''}
            yearName={year?.name ?? ''}
            onYear={(yearId) => set({ year: yearId, month: undefined, sel: undefined })}
            by={by}
            onBy={(next) => set({ by: next === 'due' ? undefined : next })}
            calendar={calendar}
            currentMonthKey={currentMonthKey}
            search={effective}
            onMonth={(key) => set({ month: key ?? 'all', sel: undefined })}
            onLate={() => set({ late: true, month: 'all', chip: undefined, status: undefined, flag: undefined, sel: undefined })}
            onFlag={(flag) => set({ flag: search.flag === flag ? undefined : flag, month: 'all', sel: undefined })}
            sameFeeCount={signals.sameFee.size}
            testCount={signals.test.size}
            money={money}
            short={short}
            onExport={() =>
              exportCsv.mutate(schoolId, {
                onError: () => toast.error(k('error.exportFailed')),
              })
            }
            exporting={exportCsv.isPending}
            onTakePayment={() => void navigate({ to: '/payments/record' })}
            onBill={() => void navigate({ to: '/invoices/generate' })}
            onMonthReport={() => backendPending(k('pending.monthReport'), ['GET /finance/schools/:s/reports/monthly · month report'], { everyClick: true })}
          />
          {invoicesQuery.isLoading && !search.agreementChainId ? (
            <p role="status" className="px-1 text-sm text-[rgb(var(--text-secondary))]">
              {k('loading')}
            </p>
          ) : (
            <>
              <InvoicesToolbar
                search={effective}
                set={set}
                view={view}
                monthOptions={monthOptions}
                gradeOptions={gradeOptions}
                termOptions={termOptions}
                showing={showing}
                bsDates={calendar === 'bs'}
              />
              <InvoicesList
                key={`${effective.month}|${by}|${effective.chip ?? ''}|${effective.late ? 1 : 0}`}
                rows={view.rows}
                grouped={effective.group === 'student'}
                signals={signals}
                schoolToday={schoolToday}
                calendar={calendar}
                lang={lang}
                gradeLabel={gradeLabel}
                money={money}
                onOpen={openInvoice}
                selectedId={search.sel}
                emptyText={emptyText}
                onClear={filtered ? () => set({ q: undefined, grade: undefined, term: undefined, chip: undefined, late: undefined, flag: undefined, status: undefined }) : undefined}
              />
            </>
          )}
        </>
      )}
    </div>
  )
}
