/**
 * An invoice that has been issued (design 2.0.6, finance/billing/invoice):
 * what is left to pay, what happened to it and the paper the family got.
 * Drafts and written-off invoices keep the older page. The dialogs and the
 * rules for what may be offered belong to the route.
 */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { AlertCircle, Banknote, Check, Clock, Phone, Printer, Send, Share, WifiOff, type LucideProps } from 'lucide-react'
import { publishPhoneChrome } from '@edforge/config/phone-chrome'
import { carryName } from '@edforge/config/carried-name'
import { useDockPlace, useFramePage, type DockJobAction } from '@edforge/config/dock-place'
import { useTranslation } from '@edforge/i18n'
import type { Invoice, Payment } from '@edforge/types'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'
import { useDownloadInvoicePdf, usePaperDelivery, useStudentAccountsInfinite, useChildReach, useUserDisplayNames } from '@edforge/finance-services'
import { useCurrency } from '@edforge/types/use-currency'
import { toast } from 'sonner'
import { showErrorToast } from '../../../lib/requestIdToast'
import { financeErrorMessage } from '../../../lib/finance-error-messages'
import { DeclineSheet, RefundWaiting } from '../receipt/RefundWaiting'
import type { VoidRequest } from './useVoidRequest'
import { Avatar, shellScroll, useIsPhone, useOnlineStatus } from '@edforge/ui'
import { ActionsMenu, type ActionsMenuItem } from '../../shared'
import { useSchoolToday } from '../../../hooks/useSchoolToday'
import { calendarKind, dayLabel } from '../../../lib/finance'
import { savePdfCopy, useShareInvoice } from '../../../lib/share-receipt'
import { useKeptInvoicePdf } from '../../../lib/useKeptInvoicePdf'
import { overdueDaysOf, isPayable } from '../invoice-detail/invoice-detail-utils'
import { useInvoiceEvents } from '../invoice-detail/useInvoiceEvents'
import { Row, Section, Timeline } from '../receipt/sections'
import { InvoicePaper } from './InvoicePaper'

const GLYPH = { width: 20, height: 20 }
const PrintGlyph = (props: LucideProps) => <Printer {...props} style={GLYPH} />
const SendGlyph = (props: LucideProps) => <Send {...props} style={GLYPH} />
const ShareGlyph = (props: LucideProps) => <Share {...props} style={GLYPH} />


export interface InvoiceRecordProps {
  schoolId: string
  invoice: Invoice
  payments: Payment[]
  /** Set when the payments could not be read, so the amount left may be old. */
  onRetryPayments?: () => void
  settings: ResolvedSettings
  /** Present for people who take payments from a bill. */
  onTake?: () => void
  /** Present for people who send reminders. */
  onRemind?: () => void
  /** When the figures on the page were last read, for the offline line. */
  readAt?: number
  voidRequest: VoidRequest
  /** Jobs that change the bill, in the order they are drawn. */
  jobs: ActionsMenuItem[]
  /** What the drawing does not have: brought forward, provenance, audit trail, notes. */
  children?: ReactNode
}

export function InvoiceRecord({ schoolId, invoice, payments, onRetryPayments, settings, onTake, onRemind, readAt, voidRequest, jobs: allJobs, children }: InvoiceRecordProps) {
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
  const day = (iso: string | undefined) => {
    if (!iso) return ''
    const plain = iso.slice(0, 10)
    if (calendar === 'bs') return dayLabel(plain, calendar, lang)
    return new Intl.DateTimeFormat(lang === 'ne' ? 'ne-NP' : 'en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${plain}T00:00:00Z`))
  }
  const readClock = (at: number) => new Intl.DateTimeFormat(lang === 'ne' ? 'ne-NP' : 'en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: settings.timezone }).format(new Date(at))
  /* The record drops the year inside the school's current one, as drawn. */
  const shortDay = (iso: string | undefined) =>
    calendar !== 'bs' && iso?.slice(0, 4) === today.slice(0, 4)
      ? new Intl.DateTimeFormat(lang === 'ne' ? 'ne-NP' : 'en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(`${iso.slice(0, 10)}T00:00:00Z`))
      : day(iso)
  const weekday = (iso: string) => new Intl.DateTimeFormat(lang === 'ne' ? 'ne-NP' : 'en-US', { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${iso.slice(0, 10)}T00:00:00Z`))
  const clock = (iso: string) => new Intl.DateTimeFormat(lang === 'ne' ? 'ne-NP' : 'en-US', { hour: 'numeric', minute: '2-digit', timeZone: settings.timezone }).format(new Date(iso))
  useFramePage()
  // One level down: on a phone the shell draws no bar above it, and the dock carries the way back.
  const chromeTitle = k('theInvoice')
  const request = voidRequest.waiting
  const jobs = request ? allJobs.filter((job) => !job.voids) : allJobs
  const [declining, setDeclining] = useState(false)
  useLayoutEffect(() => publishPhoneChrome({ chrome: 'pushed', title: chromeTitle, hideTabBar: false }).release, [chromeTitle])
  // The record tells what happened to the bill, oldest first: lateness is the badge's job.
  const events = useInvoiceEvents(invoice, payments, format).filter((e) => e.kind !== 'created' && e.kind !== 'overdue')
  const approver = voidRequest.principal || t('receiptPage.thePrincipal')
  const asker = voidRequest.asker ?? t('receiptPage.someone')
  const delivery = usePaperDelivery(schoolId, 'invoice', [invoice.id])
  const sends = [...(delivery.data?.[0]?.deliveryKnown ? delivery.data[0].messages : [])].reverse()
  const billedTo = sends.at(-1)?.people[0]?.name
  const senders = useUserDisplayNames(sends.map((m) => m.sentBy))
  const history = [
    ...[...events].reverse().map((e) => ({ key: e.key, at: e.at, title: e.kind === 'issued' ? k('issued') : e.kind === 'cancelled' ? k('badge.void') : e.title, sub: e.sub, time: '', strong: e.strong })),
    ...sends.map((m, i) => {
      const who = m.people[0]?.name
      const word = m.state === 'failed' ? 'messageFailed' : m.state === 'delivered' ? 'messageDelivered' : 'messageSent'
      return { key: m.messageId, at: m.sentAt, title: k(i === 0 ? word : `${word}Again`, { name: who ?? k('theFamily') }), sub: senders[m.sentBy] && senders[m.sentBy] !== m.sentBy ? t('invoiceDetail.timeline.by', { name: senders[m.sentBy] }) : null, time: clock(m.sentAt), strong: false }
    }),
    ...(request
      ? [{ key: request.id, at: request.requestedAt, title: k('voidAsked'), sub: k('voidAskedSub', { asker, name: approver }), time: '', strong: true }]
      : []),
  ].sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
  const undelivered = delivery.data?.some((d) => d.deliveryKnown && d.state === 'failed')
  const approving = useRef(false)
  const download = useDownloadInvoicePdf()
  const share = useShareInvoice()
  const paperRead = useKeptInvoicePdf(schoolId, invoice.id, `${invoice.status}:${invoice.amountDue}`, online)
  // Only with no connection: someone else may have changed the bill, and the server prints it as it stands.
  const kept = online || paperRead.isError ? undefined : paperRead.data
  // The paper is a PDF the server makes: it needs a connection, or the copy kept from when the page had one.
  const paperReady = online || !!kept
  const sharePdf = () => share.mutate({ schoolId, invoiceId: invoice.id, invoiceNumber: invoice.invoiceNumber, title: invoice.invoiceNumber, kept, onFresh: paperRead.keep })
  // Who to call comes from the account read: the server leaves out a guardian who may not be contacted.
  const account = useStudentAccountsInfinite(schoolId, { studentId: invoice.studentId, include: 'payerContact' }).items[0]
  const guardian = account?.payerContact
  const guardianName = guardian?.name ?? ''
  // A "no contact" mark on a brother's or sister's record counts too.
  const reachOf = useChildReach(schoolId, invoice.studentId)
  const reach = guardian ? reachOf(guardian) : 'unknown'
  const print = () =>
    kept
      ? savePdfCopy(kept, `${invoice.invoiceNumber || 'invoice'}.pdf`)
      : download.mutate({ schoolId, invoiceId: invoice.id, invoiceNumber: invoice.invoiceNumber }, { onSuccess: paperRead.keep })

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

  /* A decision says why it waits and sends nothing without a connection; its buttons are off then too. */
  const fail = (err: unknown, fallback: string) => showErrorToast(financeErrorMessage(err, t) ?? fallback, err)
  const approveVoid = () => {
    // The dock stays on screen while the answer is out: one approval at a time.
    if (approving.current) return
    approving.current = true
    void voidRequest.approve
      .mutateAsync({ requestId: request!.id })
      .then(
        () => toast.success(k('voidDone')),
        (err) => fail(err, k('voidApproveFailed')),
      )
      .finally(() => {
        approving.current = false
      })
  }
  const withdrawVoid = () => void voidRequest.withdraw.mutateAsync({ requestId: request!.id }).then(() => toast.success(t('receiptPage.withdrawn')), (err) => fail(err, t('receiptPage.withdrawFailed')))
  const schoolDate = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: settings.timezone }).format(d)
  const askedWhen = !request
    ? ''
    : schoolDate(new Date(request.requestedAt)) === today
      ? k('askedToday', { time: clock(request.requestedAt) })
      : t('receiptPage.askedWhen', { date: day(request.requestedAt), time: clock(request.requestedAt) })

  const takeLabel = k('take', { amount: money(left) })
  const figure = money(!voided && left > 0 ? left : charged)
  const symbol = /^\D+/.exec(figure)?.[0] ?? ''
  const gradeLevel = (invoice as { gradeLevel?: string }).gradeLevel
  /* The account's own balance, over every bill: this invoice alone can't say a family is paid up. Unread says nothing. */
  const standing = account ? (account.balance > 0 ? k('owes', { amount: money(account.balance) }) : k('paidUp')) : ''
  const printJob: DockJobAction = { onPress: print, icon: PrintGlyph, style: 'quiet', enabled: paperReady }
  /* Where reminding is the only money job, the drawing names who gets it. */
  const remindName = !onTake && guardianName ? k('remindName', { name: guardianName.split(' ')[0] }) : null
  const remindJob = onRemind ? { [remindName ?? k('remind')]: { onPress: onRemind, icon: SendGlyph, style: 'quiet' as const, enabled: online } } : null
  useDockPlace({
    shape: 'record',
    kind: 'Invoice',
    back: { label: t('invoices.title'), href: '/finance/invoices' },
    jobs: voidRequest.deciding
      ? {
          [t('receiptPage.decline')]: { onPress: () => setDeclining(true), style: 'quiet', enabled: online },
          [k('approve')]: { onPress: approveVoid, style: 'filled', enabled: online && !voidRequest.approve.isPending },
        }
      : left > 0 && onTake
        ? { ...remindJob, [takeLabel]: { onPress: onTake, style: 'filled', enabled: online } }
        : left > 0
          ? (remindJob ?? { [k('print')]: printJob })
          : { [k('share')]: { onPress: sharePdf, icon: ShareGlyph, style: 'quiet', enabled: paperReady }, [k('print')]: printJob },
    more: [
      // Where the dock already prints and there is nothing else to do, there is no menu.
      ...(paperReady && jobs.length > 0 ? [{ label: k('print'), icon: Printer, onPress: print }] : []),
      // The dock's menu has no greyed row: a job that needs a connection is left out until there is one.
      ...jobs.filter((job) => !job.disabled).map((job) => ({ label: job.label, onPress: job.onClick })),
    ],
  })

  const paper = (
    <InvoicePaper
      label={k('theInvoice')}
      school={invoice.schoolName}
      stamp={voided ? { word: k('stampVoid'), tone: 'void' } : paid ? { word: k('badge.paid'), tone: 'paid' } : undefined}
      numberLabel={k('invoice')}
      number={invoice.invoiceNumber}
      issuedLabel={k('issued')}
      issued={day(invoice.issuedDate)}
      issuedDay={invoice.issuedDate ? weekday(invoice.issuedDate) : undefined}
      billedForLabel={k('billedFor')}
      billedFor={billedTo ?? invoice.studentName}
      billedForSub={billedTo ? k('forStudent', { name: invoice.studentName }) : undefined}
      lines={(invoice.lineItems ?? []).map((l) => {
        const item = l.discount ? k('discounted', { item: l.description, amount: money(l.discount) }) : l.description
        return {
          id: l.id,
          label: l.taxAmount ? k('taxed', { item, amount: money(l.taxAmount) }) : item,
          /* On the paper a line is a figure; the currency is named once, on the total. */
          amount: money(l.total).replace(/^[^\d\u0966-\u096f-]+/, ''),
        }
      })}
      totalLabel={k('toPay')}
      total={money(invoice.grandTotal)}
      due={k('dueOn', { date: day(invoice.dueDate) })}
      note={k('payNote', { number: invoice.invoiceNumber })}
    />
  )

  const main = (
    <div className="min-w-0">
      <div className="mt-1 flex items-center gap-2.5">
        <span className="rcp-badge" data-tone={paid ? 'paid' : late > 0 ? 'warn' : undefined}>
          {late > 0 && !paid && !voided && <Clock aria-hidden="true" size={14} strokeWidth={2.25} />}
          {paid && <Check aria-hidden="true" size={14} strokeWidth={2.25} />}
          {badge}
        </span>
        {/* Beside the badge on a phone and on touch: elsewhere the number is the page title above. */}
        <span className={isPhone ? undefined : 'hidden pointer-coarse:inline'}>
          <span className="rcp-sub">{invoice.invoiceNumber}</span>
        </span>
      </div>
      <div className="rcp-sub mt-2.5">
        {voided ? k('nothingToPay') : left > 0 ? k('leftOf', { amount: money(charged) }) : k('paidInFull', { amount: money(charged) })}
      </div>
      <span className="rcp-hero rcp-display">
        <small>{symbol}</small>
        {figure.slice(symbol.length)}
      </span>
      {left > 0 && <div className="rcp-sub">{`${k(late > 0 ? 'wasDue' : 'dueOn', { date: day(invoice.dueDate) })}${invoice.dueDate ? ` · ${weekday(invoice.dueDate)}` : ''}`}</div>}

      {!online && (
        <div className="rcp-note mt-3" role="status" data-page-offline="">
          <WifiOff aria-hidden="true" size={20} strokeWidth={1.75} />
          <span>
            <b>{k('offline')}</b> {kept ? k('offlineKept') : k('offlineDetail')}
            {!kept && readAt && settings.timezone ? ` ${k('offlineAsOf', { time: readClock(readAt) })}` : ''}
          </span>
        </div>
      )}
      {request && (
        <div className="mt-3">
          <RefundWaiting
            title={voidRequest.deciding ? k('voidWaitsForYou') : k('voidWaitsFor', { name: approver })}
            what={
              <>
                <b>{k('voidWhat', { amount: money(request.amount) })}</b> “{request.reason}”
              </>
            }
            note={
              voidRequest.deciding
                ? k('voidApproveNote', { asker, when: askedWhen, amount: money(request.amount), student: invoice.studentName, payer: billedTo ?? guardianName })
                : k('voidWaitingNote', { asker: voidRequest.mine ? t('receiptPage.you') : asker, when: askedWhen, name: approver })
            }
            approveLabel={k('approveVoid')}
            onApprove={voidRequest.deciding ? approveVoid : undefined}
            onDecline={voidRequest.deciding ? () => setDeclining(true) : undefined}
            onWithdraw={voidRequest.mine ? withdrawVoid : undefined}
            busy={!online || voidRequest.approve.isPending || voidRequest.decline.isPending || voidRequest.withdraw.isPending}
          />
          <DeclineSheet
            open={declining}
            title={k('voidDeclineTitle')}
            asker={asker}
            busy={!online || voidRequest.decline.isPending}
            onCancel={() => setDeclining(false)}
            onConfirm={(reason) =>
              void voidRequest.decline.mutateAsync({ requestId: request.id, reason }).then(
                () => {
                  setDeclining(false)
                  toast.success(t('receiptPage.declined', { name: asker }))
                },
                (err) => fail(err, k('voidDeclineFailed')),
              )
            }
          />
        </div>
      )}
      {onRetryPayments && (
        <div className="rcp-note mt-3" data-tone="error" role="alert">
          <AlertCircle aria-hidden="true" size={20} strokeWidth={1.75} />
          <div>
            <b>{k('paymentsFailed')}</b>
            <p>{k('paymentsFailedDetail')}</p>
            <button type="button" className="inline-flex min-h-6 items-center font-semibold text-[rgb(var(--tint))]" onClick={onRetryPayments}>
              {k('tryAgain')}
            </button>
          </div>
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
          sub={[gradeLevel && k('grade', { grade: gradeLevel }), standing].filter(Boolean).join(' · ')}
          href={`/finance/accounts/${invoice.studentId}`}
          onPress={() => void navigate({ to: '/accounts/$studentId', params: { studentId: invoice.studentId }, state: carryName(invoice.studentName), search: {} as never })}
        />
        {(reach === 'restricted' || reach === 'unchecked') && (
          <p data-clarity-mask="true" className="text-sm text-text-secondary">
            {guardianName} · {t(`accountsList.contact.${reach === 'restricted' ? 'restricted' : 'askOffice'}`)}
          </p>
        )}
        {reach === 'allowed' && guardian?.phone && (
          <Row
            lead={
              <span aria-hidden="true" className="grid h-10 w-10 flex-none place-items-center rounded-full bg-background-tertiary text-text-secondary">
                <Phone size={18} strokeWidth={1.75} />
              </span>
            }
            title={guardianName}
            sub={[guardian.relationship, guardian.phone].filter(Boolean).join(' · ')}
            href={`tel:${guardian.phone}`}
            onPress={() => window.location.assign(`tel:${guardian.phone}`)}
          />
        )}
      </Section>

      {history.length > 0 && (
        <Timeline heading={k('happened')} events={history.map((e) => ({ key: e.key, title: e.title, strong: e.strong, line: [shortDay(e.at), e.time, e.sub].filter(Boolean).join(' · ') }))} />
      )}

      {children && <div className="mt-5 flex flex-col gap-4 empty:hidden">{children}</div>}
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
              <button type="button" className="rcp-headbtn" disabled={!online} onClick={onRemind}>
                <Send aria-hidden="true" size={18} strokeWidth={1.75} />
                {remindName ?? k('remindHead')}
              </button>
            )}
            <button type="button" className="rcp-headbtn" disabled={!paperReady} onClick={print}>
              <Printer aria-hidden="true" size={18} strokeWidth={1.75} />
              {k('print')}
            </button>
            <ActionsMenu items={jobs} label={k('more')} triggerClassName="rcp-more" />
            {/* A void that waits for this person is decided first. */}
            {left > 0 && onTake && !voidRequest.deciding && (
              <button type="button" className="rcp-headbtn" data-filled="" disabled={!online} onClick={onTake}>
                <Banknote aria-hidden="true" size={18} strokeWidth={1.75} />
                {takeLabel}
              </button>
            )}
          </div>
        </div>
      )}
      {isPhone && <h1 className="sr-only">{invoice.invoiceNumber}</h1>}
      {isPhone ? (
        <>
          {main}
          <div className="rcp-ghrow">
            <h2 className="rcp-gh">{k('theInvoice')}</h2>
            <button type="button" className="rcp-headbtn" aria-label={k('shareInvoice')} disabled={!paperReady} onClick={sharePdf}>
              <Share aria-hidden="true" size={18} strokeWidth={1.75} />
            </button>
          </div>
          {paper}
        </>
      ) : (
        <div className="rcp-cols">
          {main}
          <div className="sticky top-18">
            <div className="rcp-label">{sends.some((m) => m.state !== 'failed') ? k('asReceived') : k('theInvoice')}</div>
            {paper}
          </div>
        </div>
      )}
    </div>
  )
}
