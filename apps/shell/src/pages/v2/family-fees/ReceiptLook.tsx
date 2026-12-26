/**
 * The chosen receipt beside the list on a wide screen (design:
 * finance/parent/fees.html): the school's paper as it was issued, amount
 * first. Pressing it opens the PDF.
 */
import { usePaymentReceipt } from '@edforge/finance-services'
import { useSchoolBranding } from '@edforge/identity-services'
import { Button, PAPER, SchoolCrest, Skeleton, brandFromSchool, dollarsInWords, amountInWords, paperColors } from '@edforge/ui'
import { formatSchoolDate } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import type { ReceiptRow } from './model'

interface ReceiptLookProps {
  schoolId: string
  schoolName?: string
  row: ReceiptRow
  money: (amount: number) => string
  method: string
  /** The school's day the receipt is dated, YYYY-MM-DD. */
  date: string
  payer?: string
  forName: string
  small?: boolean
  onOpen: () => void
}

export function ReceiptLook({ schoolId, schoolName, row, money, method, date, payer, forName, small, onOpen }: ReceiptLookProps) {
  const { t, i18n } = useTranslation('portal')
  const read = usePaymentReceipt(row.paymentId, schoolId)
  const identity = useSchoolBranding(schoolId).data
  const open = t('familyFees.openAmount', { amount: money(row.amount) })

  if (read.isLoading) return <Skeleton className={small ? 'h-62.5 w-45 rounded-md' : 'h-75 w-54 rounded-md'} />
  if (!read.data) return <Button variant="plain" size="sm" onClick={onOpen}>{open}</Button>

  const receipt = read.data
  const name = schoolName ?? receipt.schoolName
  const brand = brandFromSchool({ name, branding: identity?.branding ?? undefined, logoUrl: identity?.urls?.logo }, PAPER.ink)
  const colors = paperColors(brand)
  const words = receipt.currency === 'USD' ? dollarsInWords(receipt.amount) : amountInWords(receipt.amount, i18n.language === 'ne' ? 'ne' : 'en')
  const from = payer ? t('familyFees.fromFor', { payer, name: forName }) : t('familyFees.for', { name: forName })

  return (
    <button type="button" aria-label={open} onClick={onOpen} className="cursor-pointer rounded-md border-0 bg-transparent p-0">
      <span data-clarity-mask="true" aria-hidden="true" className={small ? 'sp-look-box sp-look-small' : 'sp-look-box'}>
        {/* allow-inline-style: the school's own ink on its paper, from its brand */}
        <span className="sp-look" style={{ '--sp-ink': colors.ink } as React.CSSProperties}>
          <span className="sp-head-look">
            <SchoolCrest brand={brand} colors={colors} size={64} label="" />
            <b className="sp-school">{name}</b>
            <span>
              {t('familyFees.receiptNumber', { number: receipt.receiptNumber })}
              <br />
              {formatSchoolDate(date, 'long', { language: i18n.language })}
            </span>
          </span>
          <span className="sp-amount">{money(receipt.amount)}</span>
          <span className="sp-method">{method}</span>
          {receipt.lineItems.map((line, i) => (
            <span key={i} role="row" className="sp-line">
              <span>{line.description}</span>
              <span>{money(line.total)}</span>
            </span>
          ))}
          <span role="row" className="sp-line sp-total">
            <span>{t('familyFees.received')}</span>
            <span>{money(receipt.amount)}</span>
          </span>
          <span className="sp-from">{words}, {from}</span>
        </span>
      </span>
    </button>
  )
}
