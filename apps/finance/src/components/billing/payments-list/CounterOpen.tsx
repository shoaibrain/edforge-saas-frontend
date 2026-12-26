/**
 * Payments before the first payment (payments.html `empty`): the counter is
 * open, a field to find who is paying, and the families who said they would
 * come in today, in the words the office wrote down. A promise is a pending
 * collection promise on a student account dated today; the list is read from
 * the accounts that owe (the server has no "promised for a day" filter).
 */
import { useMemo, type MouseEvent } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { Avatar, ErrorState } from '@edforge/ui'
import { useCollectionNotes, useSchoolFamilies, useStudentAccountsInfinite } from '@edforge/finance-services'
import type { StudentAccount } from '@edforge/types'
import { WhoField } from '../bill/WhoField'
import { gradeLabelOf } from '../generate-invoice/labels'
import { useLocalNumbers } from '../../../hooks/useLocalNumbers'

export interface CounterOpenProps {
  schoolId: string
  /** The school's day, YYYY-MM-DD. */
  today: string
  money: (amount: number) => string
  /** Takes payments; a vice principal reads the amounts and takes none. */
  canTake: boolean
}

function expectedToday(accounts: readonly StudentAccount[], today: string): StudentAccount[] {
  return accounts.filter((a) => a.promise?.state === 'pending' && a.promise.promisedDate.slice(0, 10) === today)
}

export function CounterOpen({ schoolId, today, money, canTake }: CounterOpenProps) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`paymentsPage.counter.${key}`, o)
  const { num } = useLocalNumbers()
  const navigate = useNavigate()
  const families = useSchoolFamilies(schoolId)
  const owing = useStudentAccountsInfinite(schoolId, { hasOutstandingBalance: true, enrollment: 'active' })
  const expected = useMemo(() => expectedToday(owing.items, today), [owing.items, today])

  const pay = (search: { studentId?: string; familyId?: string }) => void navigate({ to: '/counter', search: search as never })
  return (
    <section className="mb-6 grid grid-cols-[minmax(0,1fr)] items-start md:gap-7 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <div>
        <h2 className="m-0 mb-1.5 text-2xl font-semibold leading-7.5 tracking-normal text-[rgb(var(--text-primary))]">{k('title')}</h2>
        <p className="m-0 mb-4 mt-3 text-sm leading-5.5 text-[rgb(var(--text-secondary))]">
          {k('none')}
          {expected.length > 0 && ` ${k('families', { count: expected.length, n: expected.length > 1 && expected.length <= 9 ? k(`words.${expected.length}`) : num(expected.length) })}`}
        </p>
        {canTake && (
          <div className="mb-4 mt-1 w-full max-w-105">
            <WhoField
              look="search"
              schoolId={schoolId}
              tokens={[]}
              onChange={(next) => {
                const picked = next[0]
                if (picked?.kind === 'student') pay({ studentId: picked.studentId })
                else if (picked?.kind === 'family') pay({ familyId: picked.familyId })
              }}
              families={families.data ?? []}
              grades={[]}
              gradeLabel={(g) => gradeLabelOf(g, t)}
              quick={[]}
              placeholder={k('find')}
            />
          </div>
        )}
      </div>
      {owing.error && owing.items.length === 0 && <ErrorState size="inline" title={t('loadFailed.families')} onRetry={() => void owing.refetch()} />}
      {expected.length > 0 && (
        <section aria-label={k('expected')}>
          <h2 className="ef-display m-0 mb-2 text-lg font-semibold leading-6.5 text-[rgb(var(--text-primary))]">{k('expected')}</h2>
          <ul className="m-0 list-none overflow-hidden rounded-xl bg-[rgb(var(--background-secondary))] p-0">
            {expected.map((a) => (
              <Expected key={a.studentId} schoolId={schoolId} account={a} money={money} canTake={canTake} />
            ))}
          </ul>
        </section>
      )}
    </section>
  )
}

/** One family: what they said, and the way to take that money. */
function Expected({ schoolId, account: a, money, canTake }: { schoolId: string; account: StudentAccount; money: (amount: number) => string; canTake: boolean }) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`paymentsPage.counter.${key}`, o)
  const navigate = useNavigate()
  const notes = useCollectionNotes(schoolId, a.studentId)
  const { id, amount } = a.promise!
  const said = notes.data?.find((n) => n.id === id)?.text
  const name = a.studentFullName ?? a.studentName
  const open = (event: MouseEvent) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    if (canTake) void navigate({ to: '/counter', search: { studentId: a.studentId } as never })
    else void navigate({ to: '/accounts/$studentId', params: { studentId: a.studentId }, search: {} as never })
  }
  return (
    <li className="flex items-center">
      <a
        href={canTake ? `/finance/counter?studentId=${encodeURIComponent(a.studentId)}` : `/finance/accounts/${encodeURIComponent(a.studentId)}`}
        onClick={open}
        className="flex min-h-14 w-full min-w-0 flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 text-[rgb(var(--text-primary))] no-underline hover:bg-[rgb(var(--background-tertiary)/0.5)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[rgb(var(--border-focus))]"
      >
        <Avatar decorative name={name || '?'} size="md" personKind="student" />
        {/* With large text the amount drops under the name, and the name under the face. */}
        <span className="min-w-0 flex-[1_1_5em] text-base">
          <span className="block text-base font-medium leading-5.5" data-clarity-mask="true">{name}</span>
          <span className="block text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]" data-clarity-mask="true">{said || k(a.balance > 0 && amount >= a.balance ? 'promisedFull' : 'promised', { amount: money(amount) })}</span>
        </span>
        {canTake ? (
          <span className="ms-auto max-w-full flex-none text-sm font-semibold leading-5.5 tabular-nums text-[rgb(var(--tint))]">{k('take', { amount: money(amount) })}</span>
        ) : (
          <span className="ms-auto max-w-full flex-none text-sm tabular-nums">{money(amount)}</span>
        )}
      </a>
    </li>
  )
}
