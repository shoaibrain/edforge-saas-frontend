/**
 * After Record on a phone (Receipt.png): the money, who paid, the receipt
 * number, what it paid and what is still owed, then the receipt into the
 * parent's hand: the share sheet (Viber, WhatsApp), the PDF, or the receipt
 * page. "Send to guardian" waits on the backend (B10), so it is not here.
 */
import { AlertTriangle, Check, Download, ReceiptText, Share2 } from 'lucide-react'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { Button, GroupedList, ListRow, MobilePageFrame, StickySaveBar } from '@edforge/ui'
import { useDownloadReceiptPdf } from '@edforge/finance-services'
import { useShareReceipt } from '../../../lib/share-receipt'
import { isWalletMethod, manualMethodLabel, type ManualMethod } from '../../../lib/finance'
import type { PayResult } from './useTakePayment'

export interface PaidSnapshot {
  name: string
  method: ManualMethod
  lines: { key: string; label: string; amount: number }[]
  stillOwed: number
  paidDate: string
}

export function PaymentDone({
  schoolId,
  result,
  snapshot,
  money,
  dateLabel,
  onNext,
  onClose,
  onOpen,
}: {
  schoolId: string
  result: PayResult
  snapshot: PaidSnapshot
  money: (n: number) => string
  dateLabel: (isoDay: string) => string
  onNext: () => void
  onClose: () => void
  onOpen: (paymentId: string) => void
}) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`takePayment.phone.done.${key}`, o)
  const share = useShareReceipt()
  const download = useDownloadReceiptPdf()
  const total = result.recorded.reduce((n, p) => n + p.amount, 0)
  const several = result.recorded.length > 1
  const numbers = result.recorded.map((p) => p.receiptNumber).filter(Boolean).join(', ')

  const onShare = (paymentId: string, receiptNumber?: string | null) =>
    share.mutate(
      { paymentId, schoolId, receiptNumber, title: k('shareTitle', { name: snapshot.name, number: receiptNumber ?? '' }) },
      { onSuccess: (outcome) => outcome === 'downloaded' && toast.success(k('downloaded')) },
    )

  if (result.recorded.length === 0) return null

  return (
    <MobilePageFrame
      title={k('title')}
      titleDisplay="hidden"
      trailing={<Button variant="ghost" onClick={onClose}>{k('close')}</Button>}
      bottomBar={<StickySaveBar primary={{ label: k('next'), onPress: onNext }} />}
    >
      <section aria-live="polite" className="flex flex-col items-center gap-1 pt-2 text-center">
        <span aria-hidden="true" className="mb-2 grid h-14 w-14 place-items-center rounded-full bg-[rgb(var(--state-success-bg))] text-[rgb(var(--state-success-fg))]">
          <Check className="h-7 w-7" />
        </span>
        <p className="m-0 text-3xl font-bold tabular-nums text-[rgb(var(--text-primary))]">{money(total)}</p>
        <p className="m-0 text-base text-[rgb(var(--text-secondary))]">{isWalletMethod(snapshot.method) ? k('received_wallet', { name: snapshot.name, method: manualMethodLabel(t, snapshot.method) }) : k(`received_${snapshot.method}`, { name: snapshot.name })}</p>
        <p className="m-0 text-sm text-[rgb(var(--text-tertiary))]">
          {[numbers ? k('receipt', { number: numbers, count: result.recorded.length }) : '', dateLabel(snapshot.paidDate)].filter(Boolean).join(' · ')}
        </p>
      </section>

      {result.failed && (
        <p role="alert" className="m-0 flex gap-2 rounded-xl bg-[rgb(var(--state-danger-bg))] px-4 py-3 text-sm text-[rgb(var(--state-danger-fg))]">
          <AlertTriangle aria-hidden="true" className="mt-0.5 h-4 w-4 flex-none" />
          {result.failed.unsure ? t('heldPayment.partly', { count: result.failed.left }) : t('takePayment.paid.partly', { count: result.failed.left, message: result.failed.message })}
        </p>
      )}

      <GroupedList aria-label={k('paid')}>
        {snapshot.lines.map((line) => (
          <ListRow key={line.key} title={line.label} value={<span className="tabular-nums text-[rgb(var(--text-primary))]">{money(line.amount)}</span>} />
        ))}
        <ListRow title={<span className="text-[rgb(var(--text-secondary))]">{k('stillOwed')}</span>} value={<b className="tabular-nums text-[rgb(var(--text-primary))]">{money(snapshot.stillOwed)}</b>} />
      </GroupedList>

      {result.recorded.map((payment) => (
        <GroupedList key={payment.id} header={several ? k('giveOne', { number: payment.receiptNumber ?? '' }) : k('give')}>
          <ListRow icon={Share2} title={k('share')} onPress={share.isPending ? undefined : () => onShare(payment.id, payment.receiptNumber)} accessory="none" />
          <ListRow
            icon={Download}
            title={k('download')}
            onPress={download.isPending ? undefined : () => download.mutate({ schoolId, paymentId: payment.id, receiptNumber: payment.receiptNumber ?? undefined })}
            accessory="none"
          />
          <ListRow icon={ReceiptText} title={k('open')} onPress={() => onOpen(payment.id)} />
        </GroupedList>
      ))}
    </MobilePageFrame>
  )
}
