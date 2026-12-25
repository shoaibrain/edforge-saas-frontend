/**
 * Payments before the first payment (FS-11, payments.html `empty`): the
 * counter is open, a field to find who is paying, and the families who said
 * they would come in today. A promise is a pending collection promise on a
 * student account dated today; the list is read from the accounts that owe
 * (the server has no "promised for a day" filter).
 */
import { useMemo, type MouseEvent } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { Avatar, GroupedList } from '@edforge/ui'
import { personPicture } from '@edforge/ui/avatar'
import { useSchoolFamilies, useStudentAccountsInfinite } from '@edforge/finance-services'
import type { StudentAccount } from '@edforge/types'
import { WhoField } from '../bill/WhoField'
import { useCanMoney } from '../../../lib/money/useCanMoney'
import { gradeLabelOf } from '../generate-invoice/labels'
import { useLocalNumbers } from '../../../hooks/useLocalNumbers'

export interface CounterOpenProps {
  schoolId: string
  /** The school's day, YYYY-MM-DD. */
  today: string
  money: (amount: number) => string
}

function expectedToday(accounts: readonly StudentAccount[], today: string): StudentAccount[] {
  return accounts.filter((a) => a.promise?.state === 'pending' && a.promise.promisedDate.slice(0, 10) === today)
}

export function CounterOpen({ schoolId, today, money }: CounterOpenProps) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`paymentsMonth.counterOpen.${key}`, o)
  const { num } = useLocalNumbers()
  const navigate = useNavigate()
  const can = useCanMoney(schoolId)
  const families = useSchoolFamilies(schoolId)
  const owing = useStudentAccountsInfinite(schoolId, { hasOutstandingBalance: true, enrollment: 'active' })
  const expected = useMemo(() => expectedToday(owing.items, today), [owing.items, today])

  const pay = (search: { studentId?: string; familyId?: string }) => void navigate({ to: '/payments/record', search: search as never })
  const open = (studentId: string) => (event: MouseEvent) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    pay({ studentId })
  }

  if (!can('take-payment')) return <p className="mb-6 mt-2 text-sm text-[rgb(var(--text-secondary))]">{k('noneYet')}</p>

  return (
    <section className="mb-6 mt-2 grid items-start md:gap-7 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <div>
        <h2 className="m-0 mb-1.5 text-2xl font-semibold leading-7.5 text-[rgb(var(--text-primary))]">{k('title')}</h2>
        <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">
          {k('noneYet')}
          {expected.length > 0 && ` ${k('expectedCount', { count: expected.length, n: expected.length <= 9 ? k(`countWords.${expected.length}`) : num(expected.length) })}`}
        </p>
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
      </div>
      {expected.length > 0 && (
        <div>
          <h2 className="ef-display m-0 mb-2 text-lg font-semibold leading-6.5 text-[rgb(var(--text-primary))]">{k('expected')}</h2>
          <GroupedList aria-label={k('expected')}>
            {expected.map((a) => {
              const name = a.studentFullName ?? a.studentName
              const amount = a.promise!.amount
              return (
                <li key={a.studentId} className="flex items-center">
                  <a
                    href={`/finance/payments/record?studentId=${encodeURIComponent(a.studentId)}`}
                    onClick={open(a.studentId)}
                    className="flex min-h-15 w-full min-w-0 items-center gap-3 px-4 py-2 text-[rgb(var(--text-primary))] no-underline hover:bg-[rgb(var(--background-tertiary)/0.5)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[rgb(var(--border-focus))]"
                  >
                    <Avatar decorative name={name || '?'} size="md" src={personPicture('student', a.studentId)} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-base font-medium leading-5.5" data-clarity-mask="true">{name}</span>
                      <span className="block text-phone-footnote text-[rgb(var(--text-secondary))]">{k(a.balance > 0 && amount >= a.balance ? 'promisedFull' : 'promised', { amount: money(amount) })}</span>
                    </span>
                    <span className="flex-none text-sm font-semibold tabular-nums text-[rgb(var(--tint))]">{k('take', { amount: money(amount) })}</span>
                  </a>
                </li>
              )
            })}
          </GroupedList>
        </div>
      )}
    </section>
  )
}
