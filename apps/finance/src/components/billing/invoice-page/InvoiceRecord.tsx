/**
 * An invoice that has been issued (design 2.0.6, finance/billing/invoice):
 * what is left to pay, what happened to it and the paper the family got.
 * Drafts and written-off invoices keep the older page. The dialogs and the
 * rules for what may be offered belong to the route.
 */
import { useEffect, useState, type ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { AlertCircle, Banknote, Printer, Send, WifiOff, type LucideProps } from 'lucide-react'
import { carryName } from '@edforge/config/carried-name'
import { useDockPlace, type DockJobAction } from '@edforge/config/dock-place'
import { useTranslation } from '@edforge/i18n'
import type { Invoice, Payment } from '@edforge/types'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'
import { useDownloadInvoicePdf, usePaperDelivery } from '@edforge/finance-services'
import { useCurrency } from '@edforge/types/use-currency'
import { Avatar, Button, shellScroll, useIsPhone, useOnlineStatus } from '@edforge/ui'
import { ActionsMenu, type ActionsMenuItem } from '../../shared'
import { useSchoolToday } from '../../../hooks/useSchoolToday'
import { calendarKind, dayLabel } from '../../../lib/finance'
import { overdueDaysOf, isPayable } from '../invoice-detail/invoice-detail-utils'
import { useInvoiceEvents } from '../invoice-detail/useInvoiceEvents'
import { Row, Section } from '../receipt/sections'
import { InvoicePaper } from './InvoicePaper'

const GLYPH = { width: 20, height: 20 }
const PrintGlyph = (props: LucideProps) => <Printer {...props} style={GLYPH} />
const SendGlyph = (props: LucideProps) => <Send {...props} style={GLYPH} />

export interface InvoiceRecordProps {
  schoolId: string
  invoice: Invoice
  payments: Payment[]
  settings: ResolvedSettings
  /** Present for people who take payments from a bill. */
  onTake?: () => void
  /** Present for people who send reminders. */
  onRemind?: () => void
  /** Jobs that change the bill, in the order they are drawn. */
  jobs: ActionsMenuItem[]
  /** What the drawing does not have: brought forward, provenance, audit trail, notes. */
  children?: ReactNode
}

export function InvoiceRecord({ schoolId, invoice, payments, settings, onTake, onRemind, jobs, children }: InvoiceRecordProps) {
  const { t, i18n } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`invoicePage.${key}`, o)
  const lang = i18n.language?.startsWith('ne') ? 'ne' : 'en'
  const navigate = useNavigate()
  const isPhone = useIsPhone()
  const online = useOnlineStatus()
  const today = useSchoolToday()
  const calendar = calendarKind(settings.calendarSystem)
  const { format, formatWhole } = useCurrency(settings, { platformLanguage: i18n.language })
  const money = (n: number) => (Number.isInteger(n) ? formatWhole(n) : format(n))
  const day = (iso: string | undefined) => (iso ? dayLabel(iso.slice(0, 10), calendar, lang) : '')
  const events = useInvoiceEvents(invoice, payments, format)
  const delivery = usePaperDelivery(schoolId, 'invoice', [invoice.id])
  const undelivered = delivery.data?.some((d) => d.deliveryKnown && d.state === 'failed')
  const download = useDownloadInvoicePdf()
  const print = () => download.mutate({ schoolId, invoiceId: invoice.id, invoiceNumber: invoice.invoiceNumber })

  const voided = invoice.status === 'cancelled'
  const paid = invoice.status === 'paid'
  const left = isPayable(invoice.status) ? Math.max(0, invoice.amountDue ?? 0) : 0
  const charged = Math.round((invoice.grandTotal - (invoice.amountCredited ?? 0)) * 100) / 100
  const late = overdueDaysOf(invoice, today, settings.timezone)
  const badge = voided ? k('badge.void') : paid ? k('badge.paid') : late > 0 ? k('badge.late', { count: late }) : invoice.status === 'partially_paid' ? k('badge.part') : k('badge.due')

  const [page, setPage] = useState<HTMLDivElement | null>(null)
  useEffect(() => {
    if (!page || typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(() => shellScroll.reset())
    watch.observe(page)
    return () => watch.disconnect()
  }, [page])

  const takeLabel = k('take', { amount: money(left) })
  const printJob: DockJobAction = { onPress: print, icon: PrintGlyph, style: 'quiet' }
  useDockPlace({
    shape: 'record',
    kind: 'Invoice',
    back: { label: t('invoices.title'), href: '/finance/invoices' },
    jobs:
      left > 0 && onTake
        ? {
            ...(onRemind ? { [k('remind')]: { onPress: onRemind, icon: SendGlyph, style: 'quiet' as const } } : {}),
            [takeLabel]: { onPress: onTake, style: 'filled' },
          }
        : left > 0 && onRemind
          ? { [k('remind')]: { onPress: onRemind, icon: SendGlyph, style: 'quiet' } }
          : { [k('print')]: printJob },
    more: [
      { label: k('print'), icon: Printer, onPress: print },
      ...jobs.map((job) => ({ label: job.label, onPress: job.onClick })),
    ],
  })

  const paper = (
    <InvoicePaper
      label={k('theInvoice')}
      school={invoice.schoolName}
      stamp={voided ? { word: k('badge.void'), tone: 'void' } : paid ? { word: k('badge.paid'), tone: 'paid' } : undefined}
      numberLabel={k('invoice')}
      number={invoice.invoiceNumber}
      issuedLabel={k('issued')}
      issued={day(invoice.issuedDate)}
      billedForLabel={k('billedFor')}
      billedFor={invoice.studentName}
      lines={(invoice.lineItems ?? []).map((l) => ({
        id: l.id,
        label: l.discount ? k('discounted', { item: l.description, amount: money(l.discount) }) : l.description,
        amount: money(l.total),
      }))}
      totalLabel={k('toPay')}
      total={money(invoice.grandTotal)}
      due={k('dueOn', { date: day(invoice.dueDate) })}
      note={k('payNote', { number: invoice.invoiceNumber })}
    />
  )

  const main = (
    <div className="min-w-0">
      <div className="mt-1 flex items-center gap-2.5">
        <span className="rcp-badge" data-tone={paid ? 'paid' : late > 0 ? 'late' : undefined}>{badge}</span>
        <span className="rcp-sub">{invoice.invoiceNumber}</span>
      </div>
      <div className="rcp-sub mt-2.5">
        {voided ? k('nothingToPay') : left > 0 ? k('leftOf', { amount: money(charged) }) : k('paidInFull', { amount: money(charged) })}
      </div>
      <span className="rcp-hero rcp-display">{money(voided ? charged : left > 0 ? left : charged)}</span>
      {left > 0 && <div className="rcp-sub">{k(late > 0 ? 'wasDue' : 'dueOn', { date: day(invoice.dueDate) })}</div>}

      {!online && (
        <div className="rcp-note mt-3" role="status" data-page-offline="">
          <WifiOff aria-hidden="true" size={20} strokeWidth={1.75} />
          <span>
            <b>{k('offline')}</b> {k('offlineDetail')}
          </span>
        </div>
      )}
      {undelivered && (
        <div className="rcp-note mt-3" data-tone="error" role="alert">
          <AlertCircle aria-hidden="true" size={20} strokeWidth={1.75} />
          <b>{k('undelivered')}</b>
        </div>
      )}

      <Section heading={k('student')}>
        <Row
          lead={<Avatar name={invoice.studentName} personKind="student" decorative className="h-10 w-10" />}
          title={invoice.studentName}
          sub={k('account')}
          href={`/finance/accounts/${invoice.studentId}`}
          onPress={() => void navigate({ to: '/accounts/$studentId', params: { studentId: invoice.studentId }, state: carryName(invoice.studentName), search: {} as never })}
        />
      </Section>

      {events.length > 0 && (
        <section aria-label={k('happened')}>
          <h2 className="rcp-gh">{k('happened')}</h2>
          <ol className="rcp-tl">
            {events.map((event) => (
              <li key={event.key}>
                <span aria-hidden="true" className="rcp-dot" data-on={event.strong || undefined} />
                <span>
                  <b>{event.title}</b>
                  <small>{[day(event.at), event.sub].filter(Boolean).join(' · ')}</small>
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {children && <div className="mt-5 flex flex-col gap-4">{children}</div>}
    </div>
  )

  return (
    <div className="rcp" ref={setPage}>
      {!isPhone && (
        <div className="pointer-coarse:hidden">
          <div className="rcp-head">
            <div className="min-w-0 flex-1">
              <h1 className="rcp-title" data-head-at-rest="">{invoice.invoiceNumber}</h1>
              {invoice.billingPeriod && <p>{invoice.billingPeriod}</p>}
            </div>
            {left > 0 && onRemind && (
              <button type="button" className="rcp-headbtn" onClick={onRemind}>
                <Send aria-hidden="true" size={18} strokeWidth={1.75} />
                {k('remind')}
              </button>
            )}
            <button type="button" className="rcp-headbtn" onClick={print}>
              <Printer aria-hidden="true" size={18} strokeWidth={1.75} />
              {k('print')}
            </button>
            <ActionsMenu items={jobs} label={t('invoiceDetail.actions.moreActions')} />
            {left > 0 && onTake && (
              <Button onClick={onTake}>
                <Banknote aria-hidden="true" className="mr-1.5 h-4 w-4" />
                {takeLabel}
              </Button>
            )}
          </div>
        </div>
      )}
      {isPhone && (
        <div role="heading" aria-level={1} className="mb-5 mt-3.5 text-center text-phone-body font-semibold leading-5.5 text-text-primary">
          {invoice.invoiceNumber}
        </div>
      )}
      {isPhone ? (
        <>
          {main}
          <h2 className="rcp-gh">{k('theInvoice')}</h2>
          {paper}
        </>
      ) : (
        <div className="rcp-cols">
          {main}
          <div className="sticky top-18">
            <div className="rcp-label">{k('asReceived')}</div>
            {paper}
          </div>
        </div>
      )}
    </div>
  )
}
