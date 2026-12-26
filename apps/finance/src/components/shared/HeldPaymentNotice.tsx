/**
 * A payment whose answer never came, shown at the counter until it is settled:
 * send the same request again (recorded once at most) or let it go.
 */
import { useState } from 'react'
import { toast } from 'sonner'
import { Button, useOnlineStatus } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { useRecordManualPayment } from '@edforge/finance-services'
import { useCurrency } from '@edforge/types/use-currency'
import { useFinanceSettings } from '../../layouts/FinanceLayout'
import { formatDate } from '../../utils/format-date'
import { methodName } from '../../lib/finance-words'
import { financeErrorMessage } from '../../lib/finance-error-messages'
import { mayHaveRecorded, releasePayment, useHeldPayments, type HeldPayment } from '../../lib/held-payment'

interface Props {
  schoolId: string
  /** Students the counter has open; none shows every held payment. */
  students: string[]
  onShow?: (studentId: string) => void
  onSettled?: () => void
  /** Keys the form beside it is still sending: it shows those itself. */
  skip?: ReadonlySet<string>
}

export const heldFor = (held: HeldPayment[], students: string[]) =>
  students.length === 0 ? held : held.filter((h) => h.students.some((s) => students.includes(s)))

export function HeldPaymentNotice({ schoolId, students, skip, ...rest }: Props) {
  const shown = heldFor(useHeldPayments(schoolId), students).filter((h) => !skip?.has(h.key))
  return (
    <>
      {shown.map((held) => (
        <Held key={held.key} schoolId={schoolId} held={held} open={students.length > 0} {...rest} />
      ))}
    </>
  )
}

function Held({ schoolId, held, open, onShow, onSettled }: { schoolId: string; held: HeldPayment; open: boolean } & Pick<Props, 'onShow' | 'onSettled'>) {
  const { t, i18n } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`heldPayment.${key}`, o)
  const settings = useFinanceSettings()
  const { format } = useCurrency(settings, { platformLanguage: i18n.language })
  const record = useRecordManualPayment(schoolId)
  const [busy, setBusy] = useState(false)
  const online = useOnlineStatus()
  const [dropping, setDropping] = useState(false)
  const { dto, key } = held

  const settle = () => {
    releasePayment(schoolId, key)
    onSettled?.()
  }
  const send = async () => {
    if (busy) return
    setBusy(true)
    try {
      const payment = await record.mutateAsync({ ...dto, idempotencyKey: key })
      toast.success(k('sent', { receipt: payment.receiptNumber ?? '' }))
      settle()
    } catch (err) {
      if (mayHaveRecorded(err, true)) toast.error(k('noAnswer'))
      else {
        toast.error(financeErrorMessage(err, t) ?? t('takePayment.failed'))
        settle()
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <section role="alert" className="flex flex-col gap-2 rounded-xl border border-[rgb(var(--state-warning-border))] bg-[rgb(var(--state-warning-bg))] px-4 py-3 text-sm text-[rgb(var(--state-warning-fg))]">
      <p className="font-semibold">{k('title')}</p>
      <p>{k('line', { amount: format(dto.amount), method: methodName(dto.gateway, t), date: dto.paidDate ? formatDate(dto.paidDate, settings) : '' })}</p>
      <p>{k(dropping ? 'dropWarning' : 'sendHelp')}</p>
      {!online && <p>{k('offline')}</p>}
      <div className="flex flex-wrap gap-2">
        {dropping ? (
          <>
            <Button className="min-h-11" variant="secondary" onClick={() => setDropping(false)}>{k('keep')}</Button>
            <Button className="min-h-11" variant="danger" onClick={settle}>{k('dropConfirm')}</Button>
          </>
        ) : (
          <>
            <Button className="min-h-11" variant="secondary" disabled={busy || !online} onClick={() => void send()}>{k(busy ? 'sending' : 'send')}</Button>
            <Button className="min-h-11" variant="ghost" disabled={busy} onClick={() => setDropping(true)}>{k('drop')}</Button>
            {!open && onShow && held.students[0] && (
              <Button className="min-h-11" variant="ghost" onClick={() => onShow(held.students[0]!)}>{k('show')}</Button>
            )}
          </>
        )}
      </div>
    </section>
  )
}
