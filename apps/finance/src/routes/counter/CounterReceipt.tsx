/** The receipt filling in beside the form, and the same paper once it is taken. */
import { useTranslation } from '@edforge/i18n'
import { useQuery } from '@tanstack/react-query'
import { apiGet } from '@edforge/api-client'
import { ReceiptPaper } from '../../components/billing/receipt/ReceiptPaper'
import { useCurrentUserName } from '../../hooks/useCurrentUserName'
import { useAppStore } from '../../stores/app.store'
import { amountInWords, dollarsInWords } from '../../utils/amount-in-words'
import { gradeLabelOf } from '../../components/billing/generate-invoice/labels'
import type { Counter } from './useCounter'
import { useCounterWords } from './words'

interface SchoolHead {
  name?: string
  address?: { street?: string; city?: string }
  phone?: string
}

export function CounterReceipt({ c, studentName }: { c: Counter; studentName: string }) {
  const { k, money, figure, fullDay, weekday, method, currency } = useCounterWords()
  const { t } = useTranslation('payments')
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const cashier = useCurrentUserName()
  const school = useQuery({
    queryKey: ['school-head', schoolId],
    queryFn: () => apiGet<SchoolHead>(`/schools/${schoolId}`),
    enabled: !!schoolId,
    staleTime: 5 * 60_000,
  })
  const paid = c.settled
  const sums = paid?.sums ?? c.sums
  const lines = paid?.lines ?? c.lines.filter((l) => c.ticked.has(l.key))
  const taken = c.taken
  const got = paid?.paid ?? c.preview
  const words = currency === 'USD' ? dollarsInWords(sums.taken) : amountInWords(sums.taken)
  const s = school.data
  // A day that can't be recorded is not printed as the day of the payment.
  const date = paid?.date ?? (c.dateProblem ? c.today : c.paidDate)
  const grade = (c.student as { currentGradeLevel?: string } | undefined)?.currentGradeLevel

  return (
    <ReceiptPaper
      label={k('receiptPreview')}
      school={s?.name ?? ''}
      schoolLine={[s?.address?.street, s?.address?.city, s?.phone].filter(Boolean).join(' · ') || undefined}
      stamp={{ word: taken ? k('paid') : '', tone: 'paid' }}
      numberLabel={k('receipt')}
      number={taken?.map((p) => p.receiptNumber).filter(Boolean).join(', ') || k('onTake')}
      dateLabel={k('date')}
      date={fullDay(date)}
      time={weekday(date)}
      fromLabel={k('receivedFrom')}
      from={
        <>
          {c.family?.primaryContact.name ? <b>{c.family.primaryContact.name} </b> : null}
          {c.family?.primaryContact.name ? `${k('for')} ` : ''}
          <b>{studentName}</b>
          {grade ? `, ${gradeLabelOf(grade, t)}` : ''}
        </>
      }
      lines={lines
        .filter((l) => (got.get(l.key) ?? 0) > 0)
        .map((l) => ({ label: l.kind === 'opening' ? k('opening') : l.title, amount: figure(got.get(l.key)!) }))}
      totalLabel={k('totalReceived')}
      total={money(sums.taken)}
      words={`${words} · ${method(paid?.method ?? c.method)}`}
      receivedBy={cashier ? k('receivedBy', { name: cashier }) : undefined}
      balance={k('balance', { amount: money(sums.left) })}
    />
  )
}
