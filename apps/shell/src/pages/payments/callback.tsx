/**
 * Where a parent lands after paying online: the design's Pay flow, after the gateway.
 * Route: /payments/callback?sessionId=xxx
 *
 * Only the server's check says what happened; nothing in the address is trusted. A payment the gateway is
 * still deciding is answered `failed` with the payment itself `pending`, so the payment's status is read
 * first: offering to try again there would take the money twice.
 */

import { useEffect, useMemo, type ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { formatSchoolDate } from '@edforge/date-utils'
import { useCurrency } from '@edforge/types/use-currency'
import { AlertTriangle, CheckCircle2, Clock, Download, Loader2, XCircle } from 'lucide-react'
import { isPaymentUnconfirmed, paidBills, useDownloadReceiptPdf, useVerifyPayment } from '../../hooks/usePayments'
import { useSettings } from '../../lib/shell-context'

const primary = `min-h-11 rounded-xl px-6 py-2 text-sm font-semibold transition-colors
  bg-[rgb(var(--action-primary-bg))] text-[rgb(var(--action-primary-fg))] hover:bg-[rgb(var(--action-primary-bg-hover))]`
const secondary = `inline-flex min-h-11 items-center gap-2 rounded-xl border border-[rgb(var(--border-primary))] px-6 py-2
  text-sm font-medium text-[rgb(var(--text-secondary))] transition-colors hover:bg-[rgb(var(--bg-tertiary))]`

function Outcome({ icon, tone, heading, note, children, actions }: {
  icon: ReactNode
  tone: string
  heading: string
  note: string
  children?: ReactNode
  actions: ReactNode
}) {
  const { t } = useTranslation('payments')
  return (
    <div className="mx-auto flex w-full max-w-sm flex-col items-center px-4 py-6 text-center">
      <h1 className="mb-8 text-base leading-normal font-semibold text-[rgb(var(--text-primary))]">{t('flow.title')}</h1>
      <div className={`mb-4 inline-flex rounded-full p-4 ${tone}`}>{icon}</div>
      <p className="max-w-full break-words text-2xl leading-tight font-semibold tabular-nums text-[rgb(var(--text-primary))]">{heading}</p>
      <p role="status" className="mt-2 text-sm leading-normal text-[rgb(var(--text-secondary))]">{note}</p>
      {children}
      <div className="mt-6 flex w-full flex-wrap justify-center gap-3">{actions}</div>
    </div>
  )
}

function Bills({ rows }: { rows: { id: string; name: string; detail: string; amount?: string }[] }) {
  return (
    <ul className="mt-6 w-full divide-y divide-[rgb(var(--border-primary))] rounded-xl bg-[rgb(var(--background-secondary))] text-left">
      {rows.map((row) => (
        <li key={row.id} className="flex flex-wrap items-center gap-x-3 px-4 py-3 max-[19em]:px-2">
          <span className="min-w-0 flex-1">
            <span className="block text-sm break-words text-[rgb(var(--text-primary))]">{row.name}</span>
            <span className="block text-xs text-[rgb(var(--text-tertiary))]">{row.detail}</span>
          </span>
          {row.amount && <span className="ml-auto text-sm tabular-nums text-[rgb(var(--text-primary))]">{row.amount}</span>}
        </li>
      ))}
    </ul>
  )
}

export default function PaymentCallbackPage() {
  const { t } = useTranslation('payments')
  const navigate = useNavigate()
  const settings = useSettings()

  // Every param but ours belongs to the gateway and is forwarded to the check.
  const { sessionId, callbackParams } = useMemo(() => {
    const search = new URLSearchParams(window.location.search)
    const gatewayParams = Object.fromEntries([...search].filter(([key]) => key !== 'sessionId' && key !== 'status'))
    return {
      sessionId: search.get('sessionId'),
      callbackParams: Object.keys(gatewayParams).length > 0 ? gatewayParams : undefined,
    }
  }, [])

  useEffect(() => {
    if (!sessionId) navigate({ to: '/parent-portal/fees' })
  }, [sessionId, navigate])

  const { data, error, refetch } = useVerifyPayment(sessionId, callbackParams)
  const savePdf = useDownloadReceiptPdf()
  const payment = data?.payment
  const { format } = useCurrency(payment?.currency ? { ...settings, currency: payment.currency } : settings)

  if (!sessionId) return null

  const toFees = () => navigate({ to: '/parent-portal/fees' })

  if (!data) {
    if (error) {
      return (
        <Outcome
          icon={<AlertTriangle className="h-8 w-8 text-[rgb(var(--state-warning-fg))]" />}
          tone="bg-[rgb(var(--state-warning-bg)/0.18)]"
          heading={t('error.failedToVerify')}
          note={t('flow.unchecked')}
          actions={
            <>
              <button type="button" onClick={toFees} className={secondary}>{t('flow.backToFees')}</button>
              <button type="button" onClick={() => void refetch()} className={primary}>{t('actions.retry')}</button>
            </>
          }
        />
      )
    }
    return (
      <Outcome
        icon={<Loader2 className="h-8 w-8 animate-spin text-[rgb(var(--action-secondary-fg))]" />}
        tone=""
        heading={t('flow.verifying')}
        note={t('flow.verifyDescription')}
        actions={null}
      />
    )
  }

  const unconfirmed = isPaymentUnconfirmed(data)
  const gateway = payment?.gateway ? t(`gateway.${payment.gateway}`, payment.gateway) : ''
  const bills = () => {
    const paid = paidBills(data)
    const detail = unconfirmed ? t('flow.waiting') : [formatSchoolDate(payment?.paidAt, 'medium'), gateway].join(' · ')
    return paid.map((bill) => {
      const amount = payment?.applications?.find((a) => a.targetType === 'invoice' && a.invoiceId === bill.id)?.amount
        ?? (paid.length === 1 ? payment?.amount : undefined)
      return { id: bill.id, name: bill.invoiceNumber, detail, amount: amount === undefined ? undefined : format(amount) }
    })
  }

  if (unconfirmed && payment) {
    return (
      <Outcome
        icon={<Clock className="h-8 w-8 text-[rgb(var(--text-secondary))]" />}
        tone="bg-[rgb(var(--background-tertiary))]"
        heading={format(payment.amount)}
        note={t('flow.confirming')}
        actions={<button type="button" onClick={toFees} className={secondary}>{t('flow.backToFees')}</button>}
      >
        <div className="mt-6 flex w-full gap-3 rounded-xl border border-[rgb(var(--border-primary))] p-4 text-left max-[19em]:px-2">
          <AlertTriangle aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-[rgb(var(--state-warning-fg))]" />
          <p className="min-w-0 text-sm leading-normal text-[rgb(var(--text-secondary))]">
            <strong className="text-[rgb(var(--text-primary))]">{t('flow.dontPayAgain')}</strong> {t('flow.askOffice')}
          </p>
        </div>
        <Bills rows={bills()} />
      </Outcome>
    )
  }

  if (data.status === 'completed' && payment) {
    return (
      <Outcome
        icon={<CheckCircle2 className="h-8 w-8 text-[rgb(var(--state-success-fg))]" />}
        tone="bg-[rgb(var(--state-success-bg)/0.18)]"
        heading={format(payment.amount)}
        note={payment.receiptNumber
          ? t('flow.paidWith', { gateway, receipt: payment.receiptNumber })
          : t('flow.paidWithNoReceipt', { gateway })}
        actions={
          <>
            {payment.receiptNumber && (
              <button
                type="button"
                disabled={savePdf.isPending}
                onClick={() => savePdf.mutate({ paymentId: payment.id, schoolId: payment.schoolId, receiptNumber: payment.receiptNumber ?? undefined })}
                className={secondary}
              >
                <Download aria-hidden className="h-4 w-4" />
                {t('flow.savePdf')}
              </button>
            )}
            <button type="button" onClick={toFees} className={`w-full ${primary}`}>{t('flow.done')}</button>
          </>
        }
      >
        <Bills rows={bills()} />
      </Outcome>
    )
  }

  const cancelled = data.status === 'cancelled'
  return (
    <Outcome
      icon={cancelled
        ? <AlertTriangle className="h-8 w-8 text-[rgb(var(--state-warning-fg))]" />
        : <XCircle className="h-8 w-8 text-[rgb(var(--state-danger-fg))]" />}
      tone={cancelled ? 'bg-[rgb(var(--state-warning-bg)/0.18)]' : 'bg-[rgb(var(--state-danger-bg)/0.18)]'}
      heading={t(cancelled ? 'flow.paymentCancelled' : 'flow.paymentFailed')}
      note={t(cancelled ? 'flow.cancelledDescription' : 'flow.failedDescription')}
      actions={
        <>
          <button type="button" onClick={toFees} className={secondary}>{t('flow.returnToInvoices')}</button>
          <button type="button" onClick={toFees} className={primary}>{t('flow.tryAgain')}</button>
        </>
      }
    />
  )
}
