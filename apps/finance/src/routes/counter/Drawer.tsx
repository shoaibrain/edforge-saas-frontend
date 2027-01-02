/**
 * Beside the search on a wide screen: what the counter has taken today, by the
 * way it came in, and the latest receipts. Every total is the server's.
 */
import { useMemo, useState } from 'react'
import { Banknote, Clock, Lock } from 'lucide-react'
import { useFinanceFlag } from '@edforge/abac'
import { Link, useNavigate } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { Avatar, Skeleton } from '@edforge/ui'
import { personPicture } from '@edforge/ui/avatar'
import { useCloseDrawer, useSchoolPaymentsInfinite } from '@edforge/finance-services'
import type { StudentAccount } from '@edforge/types'
import { useSchoolTimeZone } from '../../hooks/useSchoolToday'
import { CloseDrawerDialog } from '../../components/billing/payments-month/CloseDrawerDialog'
import { useFinanceSettings } from '../../layouts/FinanceLayout'
import { dayLabel, calendarKind } from '../../lib/finance'
import { momentOf, takenOn } from './model'
import { useDrawerDay } from './useDrawerDay'
import { useClockTime, useCounterWords } from './words'
import { Group, ReadFailed, Row, SectionHead } from './parts'

const SHOWN = 5
/** The drawer's methods, darkest first. */
const SHADES = [1, 0.66, 0.42, 0.24, 0.16]
const shade = (i: number) => {
  const share = SHADES[Math.min(i, SHADES.length - 1)] * 100
  return { background: share === 100 ? 'rgb(var(--text-primary))' : `color-mix(in srgb, rgb(var(--text-primary)) ${share}%, transparent)` }
}

export interface DrawerProps {
  schoolId: string
  today: string
  /** An accountant closes a drawer of their own. */
  ownsDrawer: boolean
  /** The families expected today, and what they said they would bring; null when the list isn't whole. */
  expected: readonly StudentAccount[] | null
}

export function Drawer({ schoolId, today, ownsDrawer, expected }: DrawerProps) {
  const { k, money, figure, gateway } = useCounterWords()
  const { i18n } = useTranslation('payments')
  const settings = useFinanceSettings()
  const timeZone = useSchoolTimeZone()
  const { day, loading, retry } = useDrawerDay(schoolId, today)
  const payments = useSchoolPaymentsInfinite(schoolId, { status: 'completed' }, { limit: 50 })
  const taken = useMemo(() => takenOn(payments.items, today, timeZone), [payments.items, today, timeZone])
  const contract = useFinanceFlag('finS6Contracts')
  const close = useCloseDrawer(schoolId)
  const [closing, setClosing] = useState(false)
  const time = useClockTime()
  const navigate = useNavigate()

  if (loading) return <Skeleton className="h-60 w-full" />
  if (!day) return <ReadFailed message={k('drawerFailed')} onRetry={retry} />
  const last = taken[0]
  const name = (method: string) => (method === 'other' ? k('otherMethod') : gateway(method))
  return (
    <>
      <section className="ct-card ct-drawer" aria-labelledby="drawer-title">
        <p id="drawer-title" className="ct-label">
          {k('atCounter')}
        </p>
        <p className="ct-dv">{money(day.total)}</p>
        <p className="ct-sub m-0">{k('receipts', { count: day.count })}</p>
        {day.total > 0 ? (
          <div aria-hidden="true" className="ct-mix">
            {day.rows.map((r, i) => (r.amount > 0 ? <span key={r.method} style={{ flexGrow: r.amount, ...shade(i) }} /> : null))}
          </div>
        ) : null}
        <dl className="ct-meth">
          {day.rows.map((r, i) => (
            <div key={r.method}>
              <dt>
                <span aria-hidden="true" className="ct-sw" style={shade(i)} />
                {name(r.method)}
                <small>{r.count}</small>
              </dt>
              <dd>{figure(r.amount)}</dd>
            </div>
          ))}
        </dl>
        {expected && expected.length > 0 ? (
          <p className="ct-fact">
            <Clock aria-hidden="true" />
            {k('moreExpected', { amount: money(expected.reduce((n, a) => n + (a.promise?.amount ?? 0), 0)), count: expected.length })}
          </p>
        ) : null}
        {ownsDrawer ? null : (
          <p className="ct-fact">
            <Banknote aria-hidden="true" />
            {k('cashToCount', { amount: money(day.cash) })}
          </p>
        )}
        {last?.receiptNumber ? (
          <p className="ct-last">
            <span>
              {k('lastReceipt')} <b>{last.receiptNumber}</b> · {last.studentName} · {time(momentOf(last))}
            </span>
            <button type="button" onClick={() => void navigate({ to: '/payments/$paymentId/receipt', params: { paymentId: last.id } })} className="ef-press ct-link">
              {k('printAgain')}
            </button>
          </p>
        ) : null}
        {ownsDrawer && contract ? (
          <button type="button" onClick={() => setClosing(true)} className="ef-press ct-btn ct-btn-plain ct-close">
            <Lock aria-hidden="true" />
            {k('closeDrawer')}
          </button>
        ) : null}
        {closing ? (
          <CloseDrawerDialog
            onClose={() => setClosing(false)}
            dayLabel={dayLabel(today, calendarKind(settings.calendarSystem), i18n.language === 'ne' ? 'ne' : 'en')}
            money={money}
            isPending={close.isPending}
            onSubmit={(countedCash, note) => close.mutateAsync({ day: today, countedCash, ...(note ? { note } : {}) })}
          />
        ) : null}
      </section>
      {payments.error ? (
        <ReadFailed message={k('takenFailed')} onRetry={() => void payments.refetch()} />
      ) : taken.length > 0 ? (
        <>
          <SectionHead title={k('takenToday')}>
            <Link to="/payments" className="ct-link">
              {k('allTaken', { count: day.count })}
            </Link>
          </SectionHead>
          <Group>
            {taken.slice(0, SHOWN).map((p) => (
              <Row
                key={p.id}
                lead={<Avatar name={p.studentName} src={personPicture('student', p.studentId)} size="md" decorative />}
                title={p.studentName}
                sub={[p.receiptNumber, gateway(p.gateway), time(momentOf(p))].filter(Boolean).join(' · ')}
                trailing={money(p.amount)}
                receipt={p.id}
              />
            ))}
          </Group>
        </>
      ) : null}
    </>
  )
}
