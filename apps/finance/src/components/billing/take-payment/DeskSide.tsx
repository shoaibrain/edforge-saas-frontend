/**
 * Beside the receipt on a computer or iPad: what this payment will do before
 * Take is pressed (the payer's account, the drawer, who gets the receipt), and
 * after it, the same three as "What changed". Taken offline (F-5b) the receipt
 * is queued: its number comes when the payment is sent.
 */
import { useId, type ReactNode } from 'react'
import { useTranslation } from '@edforge/i18n'
import { Button, cn } from '@edforge/ui'

export interface DeskEffect {
  /** The payer's first name, for "Aarav’s account"; the family's name for a family. */
  account: string
  /** What the payer's own bills owe after the payment; absent when that is not known (a request failed). */
  owedAfter?: number
  /** The drawer before and after; absent when the counter has not read the drawer. */
  drawer?: { mine: boolean; before: number; after: number }
  /** The guardian's first name, when the payer has one on file. */
  guardian?: string
}

function Rows({ children, className }: { children: ReactNode; className?: string }) {
  return <dl className={cn('flex flex-col [&>div:last-of-type]:border-b-0', className)}>{children}</dl>
}

function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-[rgb(var(--separator))] py-1.75 text-sm">
      <dt className="text-[rgb(var(--text-secondary))]">{label}</dt>
      <dd className="text-right font-semibold tabular-nums text-[rgb(var(--text-primary))]">{value}</dd>
    </div>
  )
}

const Arrow = () => <em className="not-italic font-normal text-[rgb(var(--text-tertiary))]">→</em>

export interface DeskTakeProps {
  effect: DeskEffect
  money: (n: number) => string
  /** "{count} receipts" when the payment needs more than one. */
  receipts?: string
  offline: boolean
  label: string
  blocked: string | null
  busy: boolean
  onTake: () => void
}

/** Before Take: the account, the drawer and the receipt, then Take. */
export function DeskTake({ effect, money, receipts, offline, label, blocked, busy, onTake }: DeskTakeProps) {
  const { t } = useTranslation('payments')
  const d = (key: string, o?: Record<string, unknown>) => t(`takePayment.desk.${key}`, o)
  const id = useId()
  return (
    <div data-save-bar="" className="ef-glass mt-3 flex flex-col rounded-2xl bg-[rgb(var(--background-secondary))] pb-4 shadow-md">
      <Rows className="px-4 pt-3.5">
        <Row label={d('account', { name: effect.account })} value={(effect.owedAfter ?? 0) > 0 ? d('owed', { amount: money(effect.owedAfter ?? 0) }) : d('paidUp')} />
        {effect.drawer && (
          <Row
            label={d(effect.drawer.mine ? 'drawerMine' : 'drawerAll')}
            value={
              <>
                {money(effect.drawer.before)} <Arrow /> {money(effect.drawer.after)}
              </>
            }
          />
        )}
        <Row label={d('receipt')} value={receipts ?? (offline ? d('queued') : effect.guardian ? d('toApp', { name: effect.guardian }) : d('toAppNone'))} />
      </Rows>
      <div className="px-4">
        <Button
          size="lg"
          variant={blocked ? 'secondary' : 'primary'}
          isLoading={busy}
          disabled={busy}
          aria-describedby={blocked ? id : undefined}
          onClick={() => !blocked && onTake()}
          className="min-h-12 w-full"
        >
          {blocked ?? label}
        </Button>
        {blocked && <span id={id} className="sr-only">{blocked}</span>}
      </div>
    </div>
  )
}

/** After Take: the same three, as they now are. */
export function WhatChanged({ effect, money, receipt, queued }: { effect: DeskEffect; money: (n: number) => string; receipt: string | null; queued: boolean }) {
  const { t } = useTranslation('payments')
  const d = (key: string, o?: Record<string, unknown>) => t(`takePayment.desk.${key}`, o)
  return (
    <section aria-labelledby="desk-changed" className="mt-7 rounded-2xl bg-[rgb(var(--background-secondary))] px-4 pb-1.5 pt-3.5">
      <h3 id="desk-changed" className="mb-1 text-lg font-semibold leading-6.5 text-[rgb(var(--text-primary))]">{d('changed')}</h3>
      <Rows>
        {effect.owedAfter !== undefined && <Row label={d('account', { name: effect.account })} value={effect.owedAfter > 0 ? d('owed', { amount: money(effect.owedAfter) }) : d('paidUp')} />}
        {effect.drawer && (
          <Row
            label={d(effect.drawer.mine ? 'drawerMine' : 'drawerAll')}
            value={
              <>
                {money(effect.drawer.before)} <Arrow /> {money(effect.drawer.after)}
              </>
            }
          />
        )}
        <Row
          label={receipt ? d('receiptNumber', { number: receipt }) : d('receipt')}
          value={queued ? d('queuedNumber') : effect.guardian ? d('inbox', { name: effect.guardian }) : d('inboxNone')}
        />
      </Rows>
    </section>
  )
}
