/**
 * Who is paying: a search, the families expected today and the ones who owe,
 * and on a wide screen the drawer being filled and what it has taken. A read
 * that fails says so; it never reads as "nobody owes".
 */
import { useMemo, useState } from 'react'
import { Search, Banknote, Clock, Lock } from 'lucide-react'
import { useFinanceFlag } from '@edforge/abac'
import { Link, useNavigate } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { Avatar, Skeleton, useIsPhone } from '@edforge/ui'
import { personPicture } from '@edforge/ui/avatar'
import {
  useCloseDrawer,
  useCollectionNotes,
  useSchoolPaymentsInfinite,
  useSearchStudents,
  useStudentAccountsInfinite,
} from '@edforge/finance-services'
import { useContactList } from '@edforge/api-client/hooks'
import type { StudentAccount } from '@edforge/types'
import { useSchoolTimeZone } from '../../hooks/useSchoolToday'
import { CloseDrawerDialog } from '../../components/billing/payments-month/CloseDrawerDialog'
import { drawerView, type DrawerView } from './model'
import { dayLabel, calendarKind } from '../../lib/finance'
import { useFinanceSettings } from '../../layouts/FinanceLayout'
import { useCounterWords } from './words'
import { gradeLabelOf } from '../../components/billing/generate-invoice/labels'
import { Card, ReadFailed, Row, SectionTitle } from './parts'

const SHOWN = 6
/** Digits and the marks people write between them: a phone number, not a name. */
const DIALLED = /^\+?[\d\s().-]{4,}$/
/** The drawer's methods, darkest first. */
const SHADES = [1, 0.66, 0.42, 0.24]

export interface FindStepProps {
  schoolId: string
  today: string
  /** The cashier's user id when the drawer is their own; null shows the whole counter. */
  own: string | null | undefined
  onPick: (studentId: string) => void
}

export function FindStep({ schoolId, today, own, onPick }: FindStepProps) {
  const { k, money } = useCounterWords()
  const { t } = useTranslation('payments')
  const phone = useIsPhone()
  const [query, setQuery] = useState('')
  const found = useSearchStudents(schoolId, query.trim())
  const owing = useStudentAccountsInfinite(schoolId, { hasOutstandingBalance: true, enrollment: 'active', sort: 'daysLate', include: 'payerContact' })
  const expected = useMemo(
    () => owing.items.filter((a) => a.promise?.state === 'pending' && a.promise.promisedDate.slice(0, 10) === today),
    [owing.items, today],
  )
  const searching = query.trim().length >= 2
  // A parent's number finds their children; the server matches phones for the roles that see them in full.
  const dialled = DIALLED.test(query.trim())
  const contacts = useContactList(schoolId, { search: query.trim() }, { canRead: dialled })
  const phoneMissed = dialled && contacts.state !== 'ready' && contacts.state !== 'loading'
  const matches = useMemo(() => {
    const byName = (found.data ?? []).map((s) => ({ studentId: s.studentId, name: s.fullName, grade: s.currentGradeLevel, parent: undefined as string | undefined }))
    if (!dialled) return byName
    const byPhone = contacts.rows.flatMap((c) =>
      c.studentAssociations.map((s) => ({ studentId: s.studentId, name: s.studentName, grade: s.gradeLevel, parent: [c.firstName, c.lastSurname].join(' ') })),
    )
    return [...new Map([...byName, ...byPhone].map((m) => [m.studentId, m])).values()]
  }, [dialled, found.data, contacts.rows])

  const account = (a: StudentAccount) => (
    <Row
      key={a.studentId}
      lead={<Avatar name={a.studentFullName ?? a.studentName} src={personPicture('student', a.studentId)} size="md" decorative />}
      title={a.studentFullName ?? a.studentName}
      sub={a.gradeLevel ? gradeLabelOf(a.gradeLevel, t) : undefined}
      trailing={
        <span className="flex flex-col items-end gap-0.5">
          {money(a.balance)}
          {a.daysLate ? <Late days={a.daysLate} /> : null}
        </span>
      }
      onPress={() => onPick(a.studentId)}
    />
  )

  const list = (
    <div>
      <label className="flex h-12 items-center gap-2.5 rounded-[14px] bg-[rgb(var(--background-tertiary))] px-3.5 text-[rgb(var(--text-secondary))] focus-within:ring-2 focus-within:ring-[rgb(var(--border-focus))]">
        <Search aria-hidden="true" className="h-5 w-5 shrink-0" />
        {/* eslint-disable-next-line edforge-design-system/prefer-ui-form-controls -- the drawn search is one filled box, icon and text together */}
        <input
          type="search"
          autoFocus={!phone}
          value={query}
          placeholder={k('searchPlaceholder')}
          aria-label={k('searchLabel')}
          onChange={(e) => setQuery(e.target.value)}
          className="min-w-0 flex-1 border-0 bg-transparent p-0 text-base text-[rgb(var(--text-primary))] shadow-none outline-none ring-0 placeholder:text-[rgb(var(--text-secondary))] focus:ring-0 focus:outline-none"
        />
      </label>
      {searching ? (
        found.isError ? (
          <ReadFailed message={k('searchFailed')} onRetry={() => void found.refetch()} />
        ) : found.isLoading || (dialled && contacts.state === 'loading') ? (
          <Skeleton className="mt-4 h-30 w-full" />
        ) : (
          <>
            {phoneMissed && <ReadFailed message={k('phoneSearchFailed')} onRetry={contacts.refetch} />}
            {matches.length ? (
              <Card className="mt-4">
                {matches.map((m) => (
                  <Row
                    key={m.studentId}
                    lead={<Avatar name={m.name} src={personPicture('student', m.studentId)} size="md" decorative />}
                    title={m.name}
                    sub={[m.parent, m.grade ? gradeLabelOf(m.grade, t) : undefined].filter(Boolean).join(' · ') || undefined}
                    onPress={() => onPick(m.studentId)}
                  />
                ))}
              </Card>
            ) : phoneMissed ? null : (
              <p className="mx-1 mt-4 text-phone-subhead text-[rgb(var(--text-secondary))]">{k('noMatch', { query: query.trim() })}</p>
            )}
          </>
        )
      ) : owing.error ? (
        <ReadFailed message={k('owingFailed')} onRetry={() => void owing.refetch()} />
      ) : owing.isLoading ? (
        <Skeleton className="mt-4 h-60 w-full" />
      ) : (
        <>
          {expected.length > 0 && (
            <>
              <SectionTitle>{k('expected')}</SectionTitle>
              <Card>{expected.map((a) => <ExpectedRow key={a.studentId} schoolId={schoolId} account={a} onPick={onPick} />)}</Card>
            </>
          )}
          <SectionTitle>{k('owes')}</SectionTitle>
          {owing.items.length === 0 ? (
            <p className="mx-1 text-phone-subhead text-[rgb(var(--text-secondary))]">{k('nobodyOwes')}</p>
          ) : (
            <Card>{owing.items.slice(0, SHOWN).map((a) => account(a))}</Card>
          )}
        </>
      )}
    </div>
  )

  if (phone) return list
  return (
    <div className="md:grid md:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] md:items-start md:gap-7">
      {list}
      {own === '' ? (
        <ReadFailed message={k('drawerFailed')} onRetry={() => window.location.reload()} />
      ) : own === undefined ? <Skeleton className="h-60 w-full" /> : <Drawer schoolId={schoolId} today={today} own={own} expected={expected} />}
    </div>
  )
}

/** A family expected today: who is coming and what they said, as written on the account. */
function ExpectedRow({ schoolId, account: a, onPick }: { schoolId: string; account: StudentAccount; onPick: (studentId: string) => void }) {
  const { money } = useCounterWords()
  const { t } = useTranslation('payments')
  const notes = useCollectionNotes(schoolId, a.studentId)
  const words = notes.data?.find((n) => n.id === a.promise?.id)?.text
  const said = words ? words[0].toLocaleUpperCase() + words.slice(1) : undefined
  const sub = [a.payerContact?.name, said].filter(Boolean).join(' · ')
  return (
    <Row
      lead={<Avatar name={a.studentFullName ?? a.studentName} src={personPicture('student', a.studentId)} size="md" decorative />}
      title={a.studentFullName ?? a.studentName}
      sub={sub || (a.gradeLevel ? gradeLabelOf(a.gradeLevel, t) : undefined)}
      trailing={money(a.balance)}
      onPress={() => onPick(a.studentId)}
    />
  )
}

function Late({ days }: { days: number }) {
  const { k } = useCounterWords()
  const tone = days > 30 ? 'bg-[rgb(var(--state-danger-bg))] text-[rgb(var(--state-danger-fg))]' : 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]'
  return (
    <span className={`inline-flex items-center gap-1 rounded-md px-1.5 text-xs leading-[1.85] font-semibold ${tone}`}>
      <Clock aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2.25} />
      {k('daysLate', { count: days })}
    </span>
  )
}

function Drawer({ schoolId, today, own, expected }: { schoolId: string; today: string; own: string | null; expected: readonly StudentAccount[] }) {
  const { k, money, method, gateway } = useCounterWords()
  const { i18n } = useTranslation('payments')
  const settings = useFinanceSettings()
  const timeZone = useSchoolTimeZone()
  const payments = useSchoolPaymentsInfinite(schoolId, {}, { limit: 50 })
  const view: DrawerView = useMemo(() => drawerView(payments.items, today, timeZone, own), [payments.items, today, timeZone, own])
  const contract = useFinanceFlag('finS6Contracts')
  const close = useCloseDrawer(schoolId)
  const [closing, setClosing] = useState(false)
  const navigate = useNavigate()
  const time = (at: string) => new Intl.DateTimeFormat(i18n.language, { hour: 'numeric', minute: '2-digit', timeZone }).format(new Date(at))

  if (payments.error) return <ReadFailed message={k('drawerFailed')} onRetry={() => void payments.refetch()} />
  if (payments.isLoading) return <Skeleton className="h-60 w-full" />
  return (
    <div>
    <Card className="p-4.5" aria-labelledby="drawer-title">
      <div id="drawer-title" className={/* allow-arbitrary-spacing: the counter's drawn sizes */ 'text-[13px] leading-[1.4] font-semibold text-[rgb(var(--text-secondary))]'}>
        {own ? k('yourDrawer') : k('atCounter')}
      </div>
      <p className={/* allow-arbitrary-spacing: the counter's drawn sizes */ "mt-1 mb-0 font-display text-[28px] leading-[34px] font-[650] text-[rgb(var(--text-primary))] tabular-nums [font-variation-settings:'wdth'_88]"}>{money(view.total)}</p>
      <p className={/* allow-arbitrary-spacing: the counter's drawn sizes */ 'm-0 text-[13px] leading-[1.4] text-[rgb(var(--text-secondary))]'}>{k('receipts', { count: view.count })}</p>
      {view.total > 0 ? (
        <div aria-hidden="true" className={/* allow-arbitrary-spacing: the counter's drawn sizes */ 'mt-3.5 mb-1 flex h-2.5 gap-[3px]'}>
          {view.rows.map((r, i) => (r.amount > 0 ? <span key={r.method} className="min-w-1.5 rounded-[4px] bg-[rgb(var(--text-primary))]" style={{ flexGrow: r.amount, opacity: SHADES[i] }} /> : null))}
        </div>
      ) : null}
      <dl className="mt-3.5 mb-1 border-t border-[rgb(var(--separator))]">
        {view.rows.map((r, i) => (
          <div key={r.method} className="flex items-baseline justify-between border-b border-[rgb(var(--separator))] py-2.25 text-sm">
            <dt>
              <span aria-hidden="true" className="mr-2.25 inline-block size-2.25 rounded-[3px] bg-[rgb(var(--text-primary))]" style={{ opacity: SHADES[i] }} />
              {r.method === 'other' ? k('otherMethod') : method(r.method)}
              <small className="ml-1.5 text-xs text-[rgb(var(--text-tertiary))]">{r.count}</small>
            </dt>
            <dd className="m-0 font-semibold tabular-nums">{money(r.amount)}</dd>
          </div>
        ))}
      </dl>
      {expected.length > 0 && (
        <p className={/* allow-arbitrary-spacing: the counter's drawn sizes */ 'mt-2.5 mb-0 flex items-center gap-2 text-[13px] leading-[1.4] text-[rgb(var(--text-secondary))]'}>
          <Clock aria-hidden="true" className="h-4 w-4" />
          {k('moreExpected', { amount: money(expected.reduce((n, a) => n + (a.promise?.amount ?? 0), 0)), count: expected.length })}
        </p>
      )}
      <p className={/* allow-arbitrary-spacing: the counter's drawn sizes */ 'mt-2.5 mb-0 flex items-center gap-2 text-[13px] leading-[1.4] text-[rgb(var(--text-secondary))]'}>
        <Banknote aria-hidden="true" className="h-4 w-4" />
        {k('cashToCount', { amount: money(view.cash) })}
      </p>
      {view.last?.receiptNumber && (
        <p className={/* allow-arbitrary-spacing: the counter's drawn sizes */ 'mt-2.5 mb-0 flex items-center justify-between gap-2.5 text-[13px] leading-[1.4] text-[rgb(var(--text-secondary))]'}>
          <span>
          {k('lastReceipt')} <b className="text-[rgb(var(--text-primary))]">{view.last.receiptNumber}</b> · {view.last.studentName}
          </span>
          <Link
            to="/payments/$paymentId/receipt"
            params={{ paymentId: view.last.id }}
            className="shrink-0 text-sm font-medium text-[rgb(var(--tint))]"
          >
            {k('printAgain')}
          </Link>
        </p>
      )}
      {own && contract && (
        <button
          type="button"
          onClick={() => setClosing(true)}
          className="ef-press mt-3 -ml-3 inline-flex min-h-10 items-center gap-2 rounded-[var(--radius-md)] px-3 text-sm font-semibold text-[rgb(var(--tint))]"
        >
          <Lock aria-hidden="true" className="h-4 w-4" />
          {k('closeDrawer')}
        </button>
      )}
      {closing && (
        <CloseDrawerDialog
          onClose={() => setClosing(false)}
          dayLabel={dayLabel(today, calendarKind(settings.calendarSystem), i18n.language === 'ne' ? 'ne' : 'en')}
          inDrawer={view.cash}
          money={money}
          isPending={close.isPending}
          onSubmit={(countedCash, note) => close.mutateAsync({ day: today, countedCash, ...(note ? { note } : {}) })}
        />
      )}
    </Card>
      {view.taken.length > 0 && (
        <>
          <div className="flex items-baseline justify-between">
            <SectionTitle>{k('takenToday')}</SectionTitle>
            <Link to="/payments" className="ef-press text-sm font-medium text-[rgb(var(--tint))]">
              {k('allTaken', { count: view.count })}
            </Link>
          </div>
          <Card>
            {view.taken.slice(0, SHOWN).map((p) => (
              <Row
                key={p.id}
                lead={<Avatar name={p.studentName} src={personPicture('student', p.studentId)} size="md" decorative />}
                title={p.studentName}
                sub={[p.receiptNumber, gateway(p.gateway), p.paidAt ? time(p.paidAt) : null].filter(Boolean).join(' · ')}
                trailing={money(p.amount)}
                onPress={() => void navigate({ to: '/payments/$paymentId/receipt', params: { paymentId: p.id } })}
              />
            ))}
          </Card>
        </>
      )}
    </div>
  )
}
