/**
 * The cheque as the family handed it over: crossed A/c payee, the payee, the
 * amount in words and figures, and the payer on the signature line. The bank
 * and number are the counter's reference exactly as typed (the API keeps no
 * separate bank or cheque-number fields). The words line is drawn in English
 * only; in Nepali the line stays empty rather than guess a spelling.
 */
import { useTranslation } from '@edforge/i18n'
import type { ReactNode } from 'react'
import { cn } from '@edforge/ui'
import { amountInWords } from './cheque-words'

export interface ChequeSlipProps {
  /** Formatted amount, e.g. "NPR 14,400". Absent for the empty-state ghost. */
  amount?: string
  amountValue?: number
  currency?: string
  reference?: string
  payer?: string
  numberFormat?: 'south_asian' | 'international'
  size?: 'md' | 'sm'
  ghost?: boolean
  className?: string
}

export function ChequeSlip({ amount, amountValue, currency, reference, payer, numberFormat = 'international', size = 'md', ghost = false, className }: ChequeSlipProps) {
  const { t, i18n } = useTranslation('payments')
  const small = size === 'sm'
  const english = !i18n.language?.startsWith('ne')
  const words = !ghost && english && amountValue !== undefined ? amountInWords(amountValue, numberFormat) : ''
  const currencyWord = currency ? t(`chequesPage.slip.currencyWord.${currency}`, { defaultValue: '' }) : ''
  const label = ghost
    ? t('chequesPage.slip.ghost')
    : payer
      ? t('chequesPage.slip.label', { amount, payer })
      : t('chequesPage.slip.labelNoPayer', { amount })
  const faint = ghost ? 'text-tertiary' : 'text-primary'

  return (
    <figure
      aria-label={label}
      data-clarity-mask={ghost ? undefined : 'true'}
      className={cn(
        'relative m-0 box-border flex flex-col justify-between gap-1.5 overflow-hidden rounded-[10px]',
        ghost ? 'border-[1.5px] border-dashed border-primary bg-transparent' : 'border-[0.5px] border-separator bg-background-secondary shadow-sm',
        small ? 'px-3.5 pb-2 pt-2.5' : 'aspect-[2.7/1] px-4 pb-2.5 pt-3 phone:aspect-auto phone:min-h-38 phone:px-3 phone:pb-2 phone:pt-2.5',
        className,
      )}
    >
      <span aria-hidden="true" className="absolute -left-2 top-5 flex -rotate-[34deg] flex-col items-center gap-px">
        <i className={cn('block h-[1.5px]', small ? 'w-14' : 'w-16 phone:w-14', ghost ? 'bg-[rgb(var(--text-tertiary))]' : 'bg-[rgb(var(--text-secondary))]')} />
        <b className={cn('whitespace-nowrap text-2xs font-semibold leading-3', ghost ? 'text-tertiary' : 'text-secondary')}>{t('chequesPage.slip.crossing')}</b>
        <i className={cn('block h-[1.5px]', small ? 'w-14' : 'w-16 phone:w-14', ghost ? 'bg-[rgb(var(--text-tertiary))]' : 'bg-[rgb(var(--text-secondary))]')} />
      </span>
      <span className={cn('self-end text-right text-xs leading-4 tabular-nums', ghost ? 'text-tertiary' : 'text-secondary')}>
        {ghost ? t('chequesPage.slip.ghostRef') : (reference ?? t('chequesPage.slip.noRef'))}
      </span>
      <SlipLine label={t('chequesPage.slip.pay')} className={small ? 'ml-[54px]' : 'ml-16 phone:ml-[54px]'} valueClass={faint} small={small}>
        {t('chequesPage.slip.payee')}
      </SlipLine>
      <span className={cn('flex gap-2', small ? 'flex-col items-stretch' : 'flex-row items-end gap-3.5 phone:flex-col phone:items-stretch phone:gap-2')}>
        <SlipLine label={currencyWord} className="flex-1" valueClass={cn('italic', faint)} small={small}>
          {words}
        </SlipLine>
        <span
          className={cn(
            'box-border grid h-8 min-w-28 flex-none place-items-center self-end whitespace-nowrap rounded-md px-2.5 text-base font-bold tabular-nums',
            !small && 'h-9 text-lg phone:h-8 phone:text-base',
            ghost ? 'border-[1.5px] border-dashed border-primary' : 'border-[1.5px] border-[rgb(var(--text-secondary))]',
          )}
        >
          {ghost || !amount ? '' : `${amount}/-`}
        </span>
      </span>
      <span className="flex min-w-36 flex-col items-end self-end phone:min-w-30">
        <span className="min-h-5 self-stretch border-b border-separator px-1 pb-0.5 text-right text-sm italic leading-5 text-primary">{ghost ? '' : (payer ?? '')}</span>
        <small className="mt-0.5 text-2xs leading-4 text-tertiary">{t('chequesPage.slip.sign')}</small>
      </span>
    </figure>
  )
}

function SlipLine({ label, children, className, valueClass, small }: { label: string; children: ReactNode; className?: string; valueClass?: string; small: boolean }) {
  return (
    <span className={cn('flex min-w-0 items-baseline gap-2.5 border-b border-separator pb-1', className)}>
      <small className="flex-none text-xs leading-4 text-secondary">{label}</small>
      <span className={cn('min-w-0 truncate font-medium', small ? 'text-sm leading-5' : 'text-base leading-6 phone:text-sm phone:leading-5', valueClass)}>{children}</span>
    </span>
  )
}
