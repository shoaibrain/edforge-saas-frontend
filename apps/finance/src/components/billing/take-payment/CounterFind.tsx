/**
 * The counter on a wide screen, before anyone is picked: search, who is
 * expected today, who owes money, and beside them the drawer being filled and
 * what was taken today. Picking a row opens that student's payment.
 */
import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { Banknote, Clock, Lock } from 'lucide-react'
import { personPicture } from '@edforge/ui/avatar'
import { useTranslation } from '@edforge/i18n'
import { Avatar, Button, GroupedList, ListRow } from '@edforge/ui'
import type { FamilyResponse } from '@edforge/types'
import type { WhoToken } from '../../../lib/finance'
import { lateWord, methodName } from '../../../lib/finance-words'
import { FinanceWordMark } from '../../shared/FinanceWordMark'
import { WhoField } from '../bill/WhoField'
import type { CounterPerson, DrawerFigures, ExpectedRow, OweRow } from './counter-desk'
import { drawerMix, stillExpected } from './desk-model'
import type { useCounterDesk } from './useCounterDesk'

type Desk = ReturnType<typeof useCounterDesk>

export interface CounterFindProps {
  schoolId: string
  desk: Desk
  families: readonly FamilyResponse[]
  gradeLabel: (g: string) => string
  money: (n: number) => string
  time: (iso: string | null | undefined) => string
  onPick: (token: WhoToken) => void
  onPrint: (paymentId: string, receiptNumber?: string) => void
  onCloseDrawer: () => void
  onOpenPayment: (paymentId: string) => void
  /** The page's heading on a tablet (a desktop names it in its hero). */
  heading?: ReactNode
}

const asToken = (p: CounterPerson): WhoToken => ({ kind: 'student', studentId: p.studentId, name: p.name, grade: p.grade })

export function CounterFind({ schoolId, desk, families, gradeLabel, money, time, onPick, onPrint, onCloseDrawer, onOpenPayment, heading }: CounterFindProps) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`takePayment.counter.${key}`, o)
  return (
    <div className="flex flex-col gap-4">
      {heading}
      <div className="grid items-start gap-7 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <div className="flex min-w-0 flex-col gap-5">
          <WhoField schoolId={schoolId} tokens={[]} onChange={(next) => next[0] && onPick(next[0])} families={families} grades={[]} gradeLabel={gradeLabel} quick={[]} placeholder={t('takePayment.findPlaceholder')} />
          <CounterLists desk={desk} money={money} gradeLabel={gradeLabel} onPick={onPick} />
        </div>
        <div className="flex min-w-0 flex-col gap-5 lg:sticky lg:top-4">
          <CounterDrawer desk={desk} money={money} time={time} onPrint={onPrint} onClose={onCloseDrawer} />
          {desk.taken.length > 0 && (
            <GroupedList
              header={
                <span className="flex items-baseline justify-between">
                  {k('taken')}
                  <Link to="/payments" className="font-semibold text-[rgb(var(--tint-ink))] hover:underline">{k('takenAll', { count: desk.drawer.count })}</Link>
                </span>
              }
            >
              {desk.taken.slice(0, 5).map((p) => (
                <ListRow
                  key={p.id}
                  leading={<Avatar decorative name={p.studentName ?? p.payerName ?? '?'} src={p.studentId ? personPicture('student', p.studentId) : undefined} size="md" />}
                  title={p.studentName ?? p.payerName ?? ''}
                  subtitle={[p.receiptNumber, methodName(p.gateway, t), time(p.createdAt)].filter(Boolean).join(' · ')}
                  value={<b className="tabular-nums text-[rgb(var(--text-primary))]">{money(p.amount)}</b>}
                  onPress={() => onOpenPayment(p.id)}
                  accessory="none"
                />
              ))}
            </GroupedList>
          )}
        </div>
      </div>
    </div>
  )
}

/** Who is expected today and who owes money; a row opens that student's payment. */
export function CounterLists({ desk, money, gradeLabel, onPick }: { desk: Pick<Desk, 'expected' | 'owing' | 'accountsLoading' | 'accountsReading' | 'accountsFailed' | 'retryAccounts' | 'accountsShort'>; money: (n: number) => string; gradeLabel: (g: string) => string; onPick: (token: WhoToken) => void }) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`takePayment.counter.${key}`, o)
  const face = (p: CounterPerson) => <Avatar decorative name={p.name} src={personPicture('student', p.studentId)} size="md" />
  const sub = (p: CounterPerson, extra?: string) => [p.grade ? gradeLabel(p.grade) : '', p.guardian, p.phone, extra].filter(Boolean).join(' · ')
  const why = (r: ExpectedRow) => (r.why.kind === 'plan' ? k('why.plan', { part: r.why.part, of: r.why.of }) : k('why.promise'))
  const failed = desk.accountsFailed ? (
    <p role="alert" className="px-1 text-sm text-[rgb(var(--text-secondary))]">
      {k('accountsFailed')}{' '}
      <button type="button" className="font-semibold text-[rgb(var(--text-primary))] underline" onClick={desk.retryAccounts}>{k('retry')}</button>
    </p>
  ) : null
  if (failed) return failed
  return (
    <>
      <GroupedList header={k('expected')}>
        {desk.expected.map((r) => (
          <ListRow key={r.studentId} leading={face(r)} title={r.name} subtitle={[r.guardian, why(r)].filter(Boolean).join(' · ')} value={<b className="tabular-nums text-[rgb(var(--text-primary))]">{money(r.amount)}</b>} onPress={() => onPick(asToken(r))} accessory="none" />
        ))}
        {!desk.accountsLoading && !desk.accountsReading && desk.expected.length === 0 && <ListRow title={<span className="text-[rgb(var(--text-secondary))]">{desk.accountsShort ? k('expectedNoneShort', { count: desk.accountsShort }) : k('expectedNone')}</span>} />}
      </GroupedList>
      {desk.accountsShort > 0 && desk.expected.length > 0 && <p className="-mt-2 px-1 text-xs text-[rgb(var(--text-tertiary))]">{k('expectedShort', { count: desk.accountsShort })}</p>}
      <GroupedList header={k('owe')}>
        {desk.owing.map((r: OweRow) => (
          <ListRow
            key={r.studentId}
            leading={face(r)}
            title={r.name}
            subtitle={sub(r)}
            value={
              <span className="flex flex-col items-end gap-0.5">
                <b className="tabular-nums text-[rgb(var(--text-primary))]">{money(r.owed)}</b>
                {r.daysLate > 0 && <FinanceWordMark word={lateWord(r.daysLate, t)} />}
              </span>
            }
            onPress={() => onPick(asToken(r))}
            accessory="none"
          />
        ))}
        {!desk.accountsLoading && !desk.accountsReading && desk.owing.length === 0 && <ListRow title={<span className="text-[rgb(var(--text-secondary))]">{k('oweNone')}</span>} />}
      </GroupedList>
    </>
  )
}

/**
 * The drawer being filled: the total, one bar of how the day's money came in
 * with each way of paying under it, what is still expected today, cash to
 * count, the last receipt and, for a cashier, Close my drawer.
 */
function CounterDrawer({ desk, money, time, onPrint, onClose }: { desk: Desk; money: (n: number) => string; time: (iso: string | null | undefined) => string; onPrint: (paymentId: string, receiptNumber?: string) => void; onClose: () => void }) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`takePayment.counter.drawer.${key}`, o)
  const d: DrawerFigures = desk.drawer
  const label = desk.accountant ? (d.since ? k('mine', { time: time(d.since) }) : k('mineNone')) : k('all')
  const mix = drawerMix(d.methods)
  const expected = stillExpected(desk.expected)
  const ink = (shade: number) => ({ background: `color-mix(in srgb, rgb(var(--text-primary)) ${shade}%, transparent)` })
  // The rows show bare figures under the drawer's total, as the approved drawer does.
  const num = (n: number) => money(n).replace(/^[^0-9०-९-]+/, '')
  return (
    <section aria-labelledby="counter-drawer" className="rounded-2xl bg-[rgb(var(--background-secondary))] p-4.5" aria-busy={desk.drawerLoading || undefined}>
      <h2 id="counter-drawer" className="text-phone-footnote font-semibold leading-4.5 text-[rgb(var(--text-secondary))]">{label}</h2>
      {desk.drawerFailed ? (
        <p role="alert" className="mt-2 text-sm text-[rgb(var(--text-secondary))]">{k('failed')}</p>
      ) : (
        <>
          <p className="mt-1 font-display text-phone-title1 font-semibold leading-8.5 tabular-nums text-[rgb(var(--text-primary))]">{money(d.total)}</p>
          <p className="text-sm text-[rgb(var(--text-secondary))]">{k('receipts', { count: d.count })}</p>
          {mix.length > 0 && (
            <>
              <div role="img" aria-label={k('mix')} className="mb-1 mt-3.5 flex h-2.5 gap-0.75">
                {mix.map((m) => (
                  <i key={m.gateway} className="block min-w-1.5 rounded" style={{ flex: m.amount, ...ink(m.shade) }} />
                ))}
              </div>
              <dl className="mb-1 mt-3.5 border-t border-[rgb(var(--separator))]">
                {mix.map((m) => (
                  <div key={m.gateway} className="flex items-baseline justify-between border-b border-[rgb(var(--separator))] py-2.25 text-sm">
                    <dt className="text-[rgb(var(--text-primary))]">
                      <i aria-hidden="true" className="mr-2.25 inline-block h-2.25 w-2.25 rounded-xs" style={ink(m.shade)} />
                      {methodName(m.gateway, t)}
                      <small className="ml-1.5 text-xs text-[rgb(var(--text-tertiary))]">{m.count}</small>
                    </dt>
                    <dd className="font-semibold tabular-nums text-[rgb(var(--text-primary))]">{num(m.amount)}</dd>
                  </div>
                ))}
              </dl>
            </>
          )}
          {expected.amount > 0 && (
            <p className="mt-2.5 flex items-center gap-2 text-phone-footnote text-[rgb(var(--text-secondary))]">
              <Clock className="h-4 w-4 flex-none" aria-hidden="true" />
              {k('expected', { amount: money(expected.amount), count: expected.families })}
            </p>
          )}
          {d.cash > 0 && (
            <p className="mt-3 flex items-center gap-2 text-phone-footnote text-[rgb(var(--text-secondary))]">
              <Banknote className="h-4 w-4 flex-none" aria-hidden="true" />
              {k('cash', { amount: money(d.cash) })}
            </p>
          )}
          {d.last && (
            <p className="mt-2.5 flex items-center justify-between gap-2.5 text-phone-footnote text-[rgb(var(--text-secondary))]">
              <span>
                {k('last')} <b className="font-semibold text-[rgb(var(--text-primary))]">{d.last.receiptNumber}</b>
                {[d.last.studentName ?? d.last.payerName, time(d.last.createdAt)].filter(Boolean).map((x) => ` · ${x}`)}
              </span>
              <button type="button" className="flex-none font-semibold text-[rgb(var(--tint-ink))] hover:underline" onClick={() => onPrint(d.last!.id, d.last!.receiptNumber ?? undefined)}>
                {k('printAgain')}
              </button>
            </p>
          )}
          {d.count === 0 && !desk.drawerLoading && <p className="mt-2 text-sm text-[rgb(var(--text-secondary))]">{k('empty')}</p>}
          {desk.drawerShort && <p className="mt-2 text-xs text-[rgb(var(--text-tertiary))]">{k('short')}</p>}
          {desk.accountant && (
            <Button variant="ghost" size="sm" className="-ml-3 mt-3" onClick={onClose}>
              <Lock className="h-4 w-4" aria-hidden="true" />
              {k('close')}
            </Button>
          )}
        </>
      )}
    </section>
  )
}
