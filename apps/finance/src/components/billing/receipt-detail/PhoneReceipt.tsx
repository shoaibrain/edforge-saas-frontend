/**
 * A receipt on a phone (#717 spec §5.2): the amount and the amount in words,
 * how and when it was paid, what it was applied to, and the receipt into the
 * parent's hand from the bottom bar (share sheet first, the PDF second).
 * The bar's More menu voids a completed receipt through the shared alert.
 */
import { useNavigate } from '@tanstack/react-router'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { GroupedList, ListRow, MobileCardRow, MobileCardList, MobilePageFrame, MoreMenu, StatusBadge, StickySaveBar, type MobilePageBack } from '@edforge/ui'
import { useDownloadReceiptPdf } from '@edforge/finance-services'
import type { Receipt } from '@edforge/types'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { calendarKind, dayLabel } from '../../../lib/finance'
import { useShareReceipt } from '../../../lib/share-receipt'
import { amountInWords } from '../../../utils/amount-in-words'
import { formatPaymentGateway } from '../invoice-detail/gateway-label'
import type { ReceiptShape } from './receipt-shape'

export function PhoneReceipt({
  receipt,
  shape,
  status,
  schoolId,
  back,
  format,
  onVoid,
}: {
  receipt: Receipt
  shape: ReceiptShape
  status: string
  schoolId: string
  back: MobilePageBack
  format: (n: number) => string
  /** Set while the payment can still be voided. */
  onVoid?: () => void
}) {
  const { t, i18n } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`receiptDetail.phone.${key}`, o)
  const lang = i18n.language?.startsWith('ne') ? 'ne' : 'en'
  const navigate = useNavigate()
  const settings = useFinanceSettings()
  const calendar = calendarKind(settings.calendarSystem)
  const share = useShareReceipt()
  const download = useDownloadReceiptPdf()
  const reference = receipt.transactionId && receipt.transactionId !== receipt.paymentId ? receipt.transactionId : undefined
  const goInvoice = (invoiceId: string) => () => void navigate({ to: '/invoices/$invoiceId', params: { invoiceId } })

  const stateLine =
    status === 'cancelled'
      ? { tone: 'neutral' as const, label: t('receiptDetail.state.voided') }
      : status === 'refunded' || status === 'partially_refunded'
        ? { tone: 'warning' as const, label: t('receiptDetail.state.refunded') }
        : null

  return (
    <MobilePageFrame
      title={k('title', { number: receipt.receiptNumber })}
      back={back}
      trailing={onVoid ? <MoreMenu label={t('receiptDetail.moreActions')} items={[{ label: k('void.action'), onSelect: onVoid }]} /> : undefined}
      bottomBar={
        <StickySaveBar
          secondary={{ label: k('download'), onPress: () => download.mutate({ schoolId, paymentId: receipt.paymentId, receiptNumber: receipt.receiptNumber }) }}
          primary={{
            label: k('share'),
            busy: share.isPending,
            disabled: share.isPending,
            onPress: () =>
              share.mutate(
                { paymentId: receipt.paymentId, schoolId, receiptNumber: receipt.receiptNumber, title: k('shareTitle', { name: receipt.studentName, number: receipt.receiptNumber }) },
                { onSuccess: (outcome) => outcome === 'downloaded' && toast.success(k('downloaded')) },
              ),
          }}
        />
      }
    >
      <section className="flex flex-col gap-1">
        <p className="m-0 text-3xl font-bold tabular-nums text-[rgb(var(--text-primary))]">{format(receipt.amount)}</p>
        <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{amountInWords(receipt.amount, lang)}</p>
        {stateLine && (
          <StatusBadge tone={stateLine.tone} size="sm" className="mt-1 self-start">
            {stateLine.label}
          </StatusBadge>
        )}
      </section>

      <GroupedList header={k('paid')}>
        <ListRow title={receipt.studentName} subtitle={receipt.studentNumber ? k('number', { number: receipt.studentNumber }) : undefined} href={`/finance/accounts/${receipt.studentId}`} onPress={() => void navigate({ to: '/accounts/$studentId', params: { studentId: receipt.studentId }, search: {} as never })} />
        <ListRow title={t('receiptDetail.aside.paidOn')} value={dayLabel(receipt.paidDate, calendar, lang)} />
        <ListRow title={t('receiptDetail.aside.method')} value={formatPaymentGateway(receipt.gateway, t)} />
        {reference && <ListRow title={t('receiptDetail.aside.reference')} value={reference} />}
        {receipt.paidBy && <ListRow title={t('receiptDetail.aside.recordedBy')} value={receipt.paidBy} />}
      </GroupedList>

      {shape.kind === 'invoice' ? (
        <MobileCardList
          header={k('appliedTo')}
          items={receipt.lineItems}
          getKey={(line) => `${line.description}-${line.total}`}
          state="ready"
          empty={{ title: k('appliedTo') }}
          renderRow={(line) => (
            <MobileCardRow
              title={line.description}
              meta={line.discount ? k('discount', { amount: format(line.discount) }) : undefined}
              trailing={format(line.total)}
              onPress={shape.invoiceId ? goInvoice(shape.invoiceId) : undefined}
            />
          )}
        />
      ) : (
        <MobileCardList
          header={k('appliedTo')}
          items={shape.rows}
          getKey={(row) => `${row.kind}-${row.invoiceId ?? row.studentId ?? ''}`}
          state="ready"
          empty={{ title: k('appliedTo') }}
          renderRow={(row) => (
            <MobileCardRow
              title={row.kind === 'previous' ? k('previousDues') : row.invoiceNumber ?? k('invoice')}
              meta={row.studentName}
              trailing={format(row.amount)}
              onPress={row.invoiceId ? goInvoice(row.invoiceId) : undefined}
            />
          )}
        />
      )}
    </MobilePageFrame>
  )
}
