/**
 * One waiting cheque: the slip beside who it is for, the receipt it made,
 * when it came in, and the bank's two answers. Only the oldest cheque gets
 * the filled button; the others are gray so the eye starts at the top.
 */
import type { ReactNode } from 'react'
import { useTranslation } from '@edforge/i18n'
import { Avatar, Button } from '@edforge/ui'
import { Check } from 'lucide-react'
import type { WaitingCheque } from './cheque-view'
import { chequeReference } from './cheque-view'
import { ChequeSlip } from './ChequeSlip'
import { billsText, firstName, type ChequeFormat } from './cheque-format'

export interface ChequeActions {
  canAct: boolean
  online: boolean
  onClear: (c: WaitingCheque) => void
  onBounce: (c: WaitingCheque) => void
  /** Why the server refused an earlier "Mark cleared", already in plain words. */
  refusal?: (c: WaitingCheque) => string | undefined
}

export function ChequeDays({ cheque, fmt }: { cheque: WaitingCheque; fmt: ChequeFormat }) {
  const { t } = useTranslation('payments')
  const vars = { count: cheque.days, num: fmt.num(cheque.days) }
  if (cheque.late) return <span className="text-state-warning-fg">{t('chequesPage.daysLate', vars)}</span>
  if (cheque.days === 0) return <>{t('chequesPage.daysToday')}</>
  return <>{t('chequesPage.days', vars)}</>
}

export function ChequeButtons({ cheque, primary, actions, compact = false }: { cheque: WaitingCheque; primary: boolean; actions: ChequeActions; compact?: boolean }) {
  const { t } = useTranslation('payments')
  const p = cheque.payment
  const name = p.studentName ?? p.receiptNumber ?? ''
  const why = `chq-why-${p.id}`
  const refused = actions.refusal?.(cheque)
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        size="sm"
        variant={primary ? 'primary' : 'secondary'}
        className="phone:flex-[1_1_140px]"
        aria-label={compact ? t('chequesPage.markClearedFor', { name }) : undefined}
        onClick={() => actions.onClear(cheque)}
      >
        <Check aria-hidden="true" className="h-4 w-4" />
        {t('chequesPage.markCleared')}
      </Button>
      <Button
        size="sm"
        variant="ghost"
        className="text-state-danger-fg hover:text-state-danger-fg aria-disabled:opacity-50 phone:flex-[1_1_140px]"
        aria-label={compact ? t('chequesPage.markBouncedFor', { name }) : undefined}
        aria-disabled={actions.online ? undefined : true}
        aria-describedby={actions.online ? undefined : why}
        onClick={() => {
          if (actions.online) actions.onBounce(cheque)
        }}
      >
        {t('chequesPage.markBounced')}
      </Button>
      {!actions.online && (
        <span id={why} className="basis-full text-xs leading-4 text-secondary">
          {t('chequesPage.offlineBounce', { receipt: p.receiptNumber ?? '' })}
        </span>
      )}
      {refused && (
        <span role="status" className="basis-full text-xs leading-4 text-state-danger-fg">
          {t('chequesPage.parked', { reason: refused })}
        </span>
      )}
    </div>
  )
}

export function ChequeRow({ cheque, primary, fmt, actions }: { cheque: WaitingCheque; primary: boolean; fmt: ChequeFormat; actions: ChequeActions }) {
  const { t } = useTranslation('payments')
  const p = cheque.payment
  const amount = fmt.money(p.amount)
  const bills = billsText(p)
  return (
    <li className="grid grid-cols-[minmax(0,560px)_minmax(0,1fr)] items-center gap-8 border-t-[0.5px] border-separator py-5 first:border-t-0 first:pt-1 md:max-lg:grid-cols-[minmax(0,470px)_minmax(0,1fr)] md:max-lg:gap-6 phone:grid-cols-1 phone:gap-3.5 phone:py-4">
      <ChequeSlip amount={amount} amountValue={p.amount} currency={fmt.currency ?? p.currency} reference={chequeReference(p)} payer={p.payerName} numberFormat={fmt.numberFormat} />
      <div className="flex min-w-0 flex-col gap-3">
        <div className="flex items-center gap-3">
          <Avatar name={p.studentName} personId={p.studentId ?? undefined} personKind="student" />
          <div className="min-w-0">
            <b className="block text-base font-semibold leading-6" data-clarity-mask="true">{p.studentName ?? '—'}</b>
            {p.gradeLevel && <span className="block whitespace-nowrap text-xs leading-4 text-secondary">{fmt.grade(p.gradeLevel)}</span>}
          </div>
        </div>
        <dl className="m-0 flex flex-col gap-1.5">
          <Fact term={t('chequesPage.received')}>
            {fmt.day(cheque.received)} <span className="text-secondary">· <ChequeDays cheque={cheque} fmt={fmt} /></span>
          </Fact>
          {p.receiptNumber && (
            <Fact term={t('chequesPage.receipt')}>
              {bills ? t('chequesPage.receiptPaid', { receipt: p.receiptNumber, bills }) : p.receiptNumber}
            </Fact>
          )}
          {p.payerName && (
            <Fact term={t('chequesPage.from')} mask>
              {t('chequesPage.fromLine', { payer: p.payerName, student: firstName(p, '') })}
            </Fact>
          )}
        </dl>
        {actions.canAct && <ChequeButtons cheque={cheque} primary={primary} actions={actions} />}
      </div>
    </li>
  )
}

function Fact({ term, children, mask }: { term: string; children: ReactNode; mask?: boolean }) {
  return (
    <div className="grid grid-cols-[76px_minmax(0,1fr)] gap-2.5 text-sm leading-5">
      <dt className="text-secondary">{term}</dt>
      <dd className="m-0 min-w-0" data-clarity-mask={mask ? 'true' : undefined}>{children}</dd>
    </div>
  )
}
