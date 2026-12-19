/**
 * Payments (F-4b, R-48): what came in today, and is the drawer right. The
 * shared table with a sheet per viewer (DT-6): the accountant opens on the
 * payments they took today; the principal, admin and vice principal open on
 * the month's refunds and voids. A row opens its receipt beside the list.
 * The day reads as one sentence above the table, with the cash in the
 * drawer one tap away; the count line under the toolbar says once who took
 * the payments. Take payment is the page's one filled action.
 * Route: /finance/payments.
 */
import { useCallback, useContext, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { Banknote, Download } from 'lucide-react'
import { Trans, useTranslation } from '@edforge/i18n'
import { Button, DataTable, InlineAlert, ListState, MobilePageFrame, OfflineBanner, PageHeader, PageShell, TableBeside, cn, focusRing, useBreakpoint, usePageActions, useTableUrlState, type ListSearch } from '@edforge/ui'
import { useCloseDrawer, useDownloadReceiptPdf, useSchoolPaymentHistory } from '@edforge/finance-services'
import type { Payment } from '@edforge/types'
import { useCurrency } from '@edforge/types/use-currency'
import { csvCell } from '@edforge/ui/csv'
import { ABACContext, useFinanceFlag, useIsSchoolAccountant, usePermission } from '@edforge/abac'
import { useAppStore } from '../../../stores/app.store'
import { useFinanceSettings, useFinanceSettingsReady } from '../../../layouts/FinanceLayout'
import { useSchoolTimeZone, useSchoolToday } from '../../../hooks/useSchoolToday'
import { backendPending } from '../../../lib/backend-pending'
import { paymentStudentLine } from '../../../lib/payment-targets'
import { calendarKind, dayLabel, drawerOn, monthName, monthOf, paymentMoment, type PaymentsTableSearch } from '../../../lib/finance'
import { methodName, paymentWord } from '../../../lib/finance-words'
import { gradeLabelOf } from '../../../components/billing/generate-invoice/labels'
import { CloseDrawerDialog } from '../../../components/billing/payments-month/CloseDrawerDialog'
import { usePaymentActions } from '../../../components/billing/payments-month/usePaymentActions'
import { dayFacts, figuresOf, filterRows, methodsOf, openingView, rowsOfView, takersOf, viewOf, type PaymentsContext, type PaymentsPersona, type PaymentsView } from '../../../components/billing/payments-table/payment-rows'
import { paymentsSheet, type PaymentsSheetDeps } from '../../../components/billing/payments-table/payments-sheet'
import { AccountantQuickLook, LeaderQuickLook } from '../../../components/billing/payments-table/PaymentQuickLooks'
import { CounterOpen } from '../../../components/billing/payments-month/CounterOpen'

export default function PaymentsPage() {
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? ''
  return <Payments key={schoolId} schoolId={schoolId} />
}

const LINK = cn('-my-1 inline-block rounded py-1 font-semibold tabular-nums text-tint-ink hover:underline', focusRing)

function Payments({ schoolId }: { schoolId: string }) {
  const { t, i18n } = useTranslation('payments')
  const k = useCallback((key: string, o?: Record<string, unknown>) => t(`paymentsTable.${key}`, o), [t])
  const lang = i18n.language?.startsWith('ne') ? 'ne' : 'en'
  const breakpoint = useBreakpoint()
  const phone = breakpoint === 'phone'
  const navigate = useNavigate()
  const raw = useSearch({ strict: false }) as PaymentsTableSearch & Record<string, unknown>
  const settings = useFinanceSettings()
  const settingsReady = useFinanceSettingsReady()
  const today = useSchoolToday()
  const timeZone = useSchoolTimeZone()
  const calendar = calendarKind(settings.calendarSystem)
  const { formatWhole } = useCurrency(settings, { platformLanguage: i18n.language })

  const me = useContext(ABACContext)?.user?.id
  const persona: PaymentsPersona = useIsSchoolAccountant(schoolId) ? 'accountant' : 'leader'
  const canReverse = usePermission('delete', 'billing', schoolId || undefined)
  const canTake = usePermission('create', 'billing', schoolId || undefined)
  const cheques = useFinanceFlag('finCheques')
  const drawerContract = useFinanceFlag('finS6Contracts')

  const paymentsQuery = useSchoolPaymentHistory(schoolId)
  const all: Payment[] = useMemo(() => paymentsQuery.data ?? [], [paymentsQuery.data])
  const loading = paymentsQuery.isLoading || !settingsReady
  const actions = usePaymentActions(schoolId)
  const download = useDownloadReceiptPdf()
  const closeDrawer = useCloseDrawer(schoolId)
  const [closingDay, setClosingDay] = useState(false)

  const go = useCallback(
    (next: ListSearch) => void navigate({ to: '/payments', search: ((prev: Record<string, unknown>) => ({ ...prev, ...next })) as never, replace: true }),
    [navigate],
  )

  const time = useCallback(
    (p: Payment) => {
      const at = new Date(paymentMoment(p))
      return Number.isNaN(at.getTime()) ? '—' : new Intl.DateTimeFormat(lang === 'ne' ? 'ne-NP' : 'en-US', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone }).format(at)
    },
    [lang, timeZone],
  )
  const thisYear = monthOf(today, calendar).year
  const day = useCallback(
    (iso: string) => {
      const label = dayLabel(iso, calendar, lang)
      return monthOf(iso, calendar).year === thisYear ? label.replace(/,?\s+\S+$/, '') : label
    },
    [calendar, lang, thisYear],
  )
  const print = useCallback((p: Payment) => download.mutate({ schoolId, paymentId: p.id, receiptNumber: p.receiptNumber ?? undefined }), [download, schoolId])

  const deps: PaymentsSheetDeps = useMemo(
    () => ({
      t,
      money: formatWhole,
      figure: (amount: number) => {
        const text = formatWhole(amount)
        const at = text.search(/\s/)
        return at > 0 ? text.slice(at + 1) : text
      },
      time,
      day,
      timeZone,
      method: (g: string) => methodName(g, t),
      word: (p: Payment) => paymentWord(cheques ? p : { ...p, clearance: undefined }, t),
      name: (p: Payment) => paymentStudentLine(p, t) ?? p.payerName ?? '—',
      cls: (p: Payment) => (p.gradeLevel ? gradeLabelOf(p.gradeLevel, t) : ''),
      monthLabel: monthName(monthOf(today, calendar), calendar, lang),
      methods: methodsOf(all).map((m) => ({ value: m, label: methodName(m, t) })),
      takers: takersOf(all),
      onPrint: print,
    }),
    [t, formatWhole, time, day, timeZone, cheques, today, calendar, lang, all, print],
  )
  const sheet = useMemo(() => paymentsSheet(persona, deps), [persona, deps])
  const url = useTableUrlState(raw, go, sheet)
  const view: PaymentsView = viewOf(persona, url.preset)
  const ctx: PaymentsContext = useMemo(() => ({ today, timeZone, calendar, me }), [today, timeZone, calendar, me])

  const viewRows = useMemo(() => rowsOfView(all, view, ctx), [all, view, ctx])
  const searchText = useCallback((p: Payment) => `${deps.name(p)} ${p.payerName ?? ''} ${p.invoiceNumber ?? ''}`, [deps])
  const shown = useMemo(
    () => filterRows(viewRows, { q: url.query.q, method: url.filter('method'), takenBy: persona === 'leader' ? url.filter('by') : undefined }, searchText),
    [viewRows, url, persona, searchText],
  )
  const narrowedBeyondView = !!url.query.q || !!url.filter('method') || (persona === 'leader' && !!url.filter('by'))
  const counts = useMemo(() => {
    if (loading || narrowedBeyondView) return undefined
    const n = (v: PaymentsView) => rowsOfView(all, v, ctx).length
    const views: PaymentsView[] = persona === 'accountant' ? ['today', 'month', 'reversed'] : ['today', 'month']
    return { '': n(openingView(persona)), ...Object.fromEntries(views.map((v) => [v, n(v)])) }
  }, [all, ctx, persona, loading, narrowedBeyondView])

  const facts = useMemo(() => dayFacts(all, ctx, drawerOn(today, all, timeZone).inDrawer), [all, ctx, today, timeZone])
  // Nobody has taken a payment today: the counter is open. A leader with reversals to read still gets the table.
  const quietDay = !loading && !paymentsQuery.isError && facts.todayCount === 0 && !url.preset && !narrowedBeyondView && (persona === 'accountant' || viewRows.length === 0)
  const sub = loading || facts.todayCount === 0 ? k('subQuiet', { day: dayLabel(today, calendar, lang) }) : k('sub', { count: facts.todayCount, amount: formatWhole(facts.todayAmount) })

  const countLine = useMemo(() => {
    if (loading || shown.length === 0) return null
    const f = figuresOf(shown, view, timeZone)
    if (view === 'reversed') return k('count.reversed', { count: f.count, amount: formatWhole(f.amount) })
    const line = k('count.payments', { count: f.count, amount: formatWhole(f.amount) })
    if (f.takers.size !== 1) return line
    const [id, name] = [...f.takers.entries()][0]!
    if (me && id === me) return k('count.byYou', { line })
    return name ? k('count.byOne', { line, name }) : line
  }, [loading, shown, view, timeZone, k, formatWhole, me])

  const openId = typeof raw.sel === 'string' ? raw.sel : undefined
  const open = openId ? all.find((p) => p.id === openId) : undefined
  const setOpen = (p: Payment | undefined) => go({ sel: p && p.id !== openId ? p.id : undefined })
  const closeOpen = () => {
    const id = openId
    go({ sel: undefined })
    if (id) requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-row-id="${id}"]`)?.focus())
  }
  const toReceipt = (p: Payment) => void navigate({ to: '/payments/$paymentId/receipt', params: { paymentId: p.id } })
  const share = async (p: Payment) => {
    const link = `${window.location.origin}/finance/payments/${p.id}/receipt`
    if (typeof navigator.share === 'function') {
      await navigator.share({ title: p.receiptNumber ?? k('title'), url: link }).catch(() => undefined)
      return
    }
    await navigator.clipboard?.writeText(link)
    toast.success(k('quick.shared'))
  }

  const takePayment = useCallback(() => void navigate({ to: '/payments/record' }), [navigate])
  const inBar = usePageActions(canTake ? [{ label: k('takePayment'), kind: 'filled', icon: Banknote, onPress: takePayment }] : null, { ipadAtRest: true })

  const daySheet = () => {
    const rows = rowsOfView(all, 'today', ctx)
    const head = ['receipt', 'time', 'student', 'class', 'method', 'amount', 'takenBy', 'state'].map((h) => k(`sheet.${h}`))
    const cells = rows.map((p) => [p.receiptNumber ?? '', time(p), deps.name(p), deps.cls(p), deps.method(p.gateway), p.amount, p.createdByName ?? '', deps.word(p)?.label ?? ''])
    const csv = [head, ...cells].map((r) => r.map(csvCell).join(',')).join('\n')
    const href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = href
    a.download = `day-sheet-${today}.csv`
    a.click()
    window.setTimeout(() => URL.revokeObjectURL(href), 100)
  }

  const methodWords = new Intl.ListFormat(lang === 'ne' ? 'ne' : 'en-GB', { type: 'conjunction' }).format(facts.otherMethods.map((m) => methodName(m, t)))
  const factsLine =
    !phone && !quietDay && !loading && !paymentsQuery.isError && facts.monthAmount + facts.todayAmount > 0 ? (
      <p className="m-0 mb-4 mt-1 text-phone-subhead leading-5.5 tabular-nums text-text-secondary" data-clarity-mask="true">
        <Trans t={t} i18nKey="paymentsTable.facts.month" values={{ amount: formatWhole(facts.monthAmount) }} components={{ b: <b className="font-semibold text-text-primary" /> }} />
        <i className="mx-1.5 not-italic text-text-tertiary" aria-hidden="true">·</i>
        <button
          type="button"
          className={LINK}
          onClick={() => (drawerContract ? setClosingDay(true) : backendPending(t('paymentsMonth.pending.closeDay'), ['POST /finance/schools/:s/drawer-closes · close a cashier drawer (edforge#1504)'], { everyClick: true }))}
        >
          {k('facts.drawer', { amount: formatWhole(facts.cashToday) })}
        </button>
        {facts.otherToday > 0 && (
          <>
            <i className="mx-1.5 not-italic text-text-tertiary" aria-hidden="true">·</i>
            <button type="button" className={LINK} onClick={() => url.setPreset('today')}>
              {k('facts.other', { amount: formatWhole(facts.otherToday), methods: methodWords })}
            </button>
          </>
        )}
      </p>
    ) : null

  const side = open ? (
    persona === 'accountant' ? (
      <AccountantQuickLook
        payment={open}
        deps={deps}
        onClose={closeOpen}
        schoolId={schoolId}
        me={me}
        onPrint={() => print(open)}
        onShare={() => void share(open)}
        onOpenReceipt={() => toReceipt(open)}
        onOpenInvoice={(invoiceId) => void navigate({ to: '/invoices/$invoiceId', params: { invoiceId } })}
        onRefund={canReverse ? () => actions.refund(open) : undefined}
        proposesRefund={actions.proposesRefund}
        // A void reverses a payment, so it follows the refund rule: the accountant proposes, the principal or
        // an admin decides. The API has no void request yet (0.126.0 approvals: refund and agreement only), so
        // whoever only proposes gets no Void here until it does.
        onVoid={canReverse && !actions.proposesRefund ? () => actions.void(open) : undefined}
      />
    ) : (
      <LeaderQuickLook
        payment={open}
        deps={deps}
        onClose={closeOpen}
        schoolId={schoolId}
        proposesRefund={actions.proposesRefund}
        onOpenReceipt={() => toReceipt(open)}
        onOpenStatement={open.studentId ? () => void navigate({ to: '/accounts/$studentId', params: { studentId: open.studentId! } }) : undefined}
      />
    )
  ) : undefined

  // Each view says what it holds when it holds nothing, so it never contradicts the day's line above it.
  const emptyView = (
    <ListState
      state="empty"
      list={k('noun')}
      layout={breakpoint}
      empty={{ title: view === 'month' ? k('empty.month', { month: deps.monthLabel }) : k(`empty.${view}`) }}
    />
  )
  const failed = (
    <InlineAlert variant="danger" title={k('error.title')}>
      {k('error.body')}{' '}
      <button type="button" className={LINK} onClick={() => void paymentsQuery.refetch()}>
        {k('error.retry')}
      </button>
    </InlineAlert>
  )

  const body = (
    <>
      <OfflineBanner className="mb-3 rounded-xl" />
      {factsLine}
      {quietDay ? (
        <CounterOpen schoolId={schoolId} today={today} money={formatWhole} />
      ) : (
        <TableBeside kind="quick" side={phone ? undefined : side}>
          <DataTable
            sheet={sheet}
            rows={loading ? [] : shown}
            url={url}
            counts={counts}
            total={viewRows.length}
            countLine={countLine}
            view={raw.view === 'cards' ? 'cards' : 'list'}
            onView={(v) => go({ view: v === 'cards' ? 'cards' : undefined })}
            openId={openId}
            onOpen={(p) => (phone ? p && toReceipt(p) : p ? setOpen(p) : closeOpen())}
            state={loading ? 'loading' : paymentsQuery.isError ? 'error' : shown.length === 0 ? (narrowedBeyondView ? 'filtered' : 'empty') : null}
            onRetry={() => void paymentsQuery.refetch()}
            stateView={paymentsQuery.isError ? failed : !loading && shown.length === 0 && !narrowedBeyondView ? emptyView : undefined}
            sortOnDevice
          />
        </TableBeside>
      )}
      {actions.dialogs}
      {closingDay && (
        <CloseDrawerDialog
          dayLabel={dayLabel(today, calendar, lang)}
          inDrawer={facts.cashToday}
          money={formatWhole}
          isPending={closeDrawer.isPending}
          onClose={() => setClosingDay(false)}
          onSubmit={(countedCash, note) => closeDrawer.mutateAsync({ day: today, countedCash, ...(note ? { note } : {}) })}
        />
      )}
    </>
  )

  if (phone)
    return (
      <MobilePageFrame chrome="root" title={k('title')}>
        <p className="m-0 mb-2 text-phone-footnote leading-4.5 text-text-secondary">{sub}</p>
        {body}
      </MobilePageFrame>
    )

  return (
    <PageShell as="div" className="flex flex-col gap-2">
      <PageHeader
        title={k('title')}
        description={sub}
        actions={
          <span className="flex gap-2">
            {breakpoint === 'desktop' && !quietDay && (
              <button type="button" onClick={daySheet} disabled={loading} className={cn('inline-flex h-10 items-center gap-2 rounded-lg px-4 text-sm font-semibold text-tint-ink hover:bg-tint-soft disabled:opacity-50', focusRing)}>
                <Download className="h-4 w-4" aria-hidden="true" />
                {k('daySheet')}
              </button>
            )}
            {canTake && !inBar && (
              <Button onClick={takePayment}>
                <Banknote className="h-4 w-4" aria-hidden="true" />
                {k('takePayment')}
              </Button>
            )}
          </span>
        }
      />
      {body}
    </PageShell>
  )
}
