/**
 * One family at a glance beside the accounts table (F-4c, FS-14): what the
 * child owes and how late, the family's other children and what each owes,
 * the oldest unpaid bill, the last payment, the plan, the last contact and
 * the guardian's number. The next step is the one filled button: Take
 * payment for the accountant, Remind for the school's leaders. Reads only
 * when it opens: the child's family, and with edforge#1768 the family's
 * accounts for what each sibling owes.
 */
import { Banknote, CalendarClock, Send } from 'lucide-react'
import { personPicture } from '@edforge/ui/avatar'
import { Avatar, Button, QuickLookCard, QuickLookFacts, Quiet } from '@edforge/ui'
import { useStudentAccountsInfinite, useStudentFamily } from '@edforge/finance-services'
import { LateWord, telHref } from './accounts-sheet'
import { lastContact, planWords, type AccountRow, type AccountsPersona } from './accounts-view'

type T = (key: string, o?: Record<string, unknown>) => string

export function AccountQuickLook({ row, persona, schoolId, contract, t, money, day, gradeLabel, onClose, onPay, onPromise, onRemind, onOpen }: {
  row: AccountRow
  persona: AccountsPersona
  schoolId: string
  contract: boolean
  t: T
  money: (n: number) => string
  day: (iso: string) => string
  gradeLabel: (g: string) => string
  onClose: () => void
  onPay: () => void
  onPromise: () => void
  onRemind: () => void
  onOpen: () => void
}) {
  const k = (key: string, o?: Record<string, unknown>) => t(`accountsTable.quick.${key}`, o)
  const a = row.account
  const family = useStudentFamily(schoolId, a.studentId).data
  const familyAccounts = useStudentAccountsInfinite(contract && a.familyId ? schoolId : '', { familyId: a.familyId })
  const owedBy = new Map(familyAccounts.items.map((x) => [x.studentId, x.balance]))
  const siblings = (family?.siblings ?? []).filter((s) => s.studentId !== a.studentId)
  const guardian = row.contact
  const accountant = persona === 'accountant'

  return (
    <QuickLookCard
      recordId={a.studentId}
      label={k('label')}
      closeLabel={k('close')}
      onClose={onClose}
      face={<Avatar decorative name={row.name || '?'} src={personPicture('student', a.studentId)} className="h-14 w-14 flex-none text-lg" />}
      title={<span data-clarity-mask="true">{row.name}</span>}
      sub={row.grade ? gradeLabel(row.grade) : undefined}
      record={{ label: k('open'), onOpen }}
      actions={
        accountant ? (
          <>
            {row.owed > 0 && (
              <Button onClick={onPay}>
                <Banknote className="h-4 w-4" aria-hidden="true" />
                {k('pay')}
              </Button>
            )}
            <Button variant="ghost" onClick={onPromise}>
              <CalendarClock className="h-4 w-4" aria-hidden="true" />
              {k('promise')}
            </Button>
          </>
        ) : (
          <Button onClick={onRemind}>
            <Send className="h-4 w-4" aria-hidden="true" />
            {guardian?.name ? k('remind', { name: guardian.name }) : k('remindFamily')}
          </Button>
        )
      }
    >
      <div className="flex flex-col gap-4">
        <div>
          <p className="m-0 text-phone-footnote text-text-secondary">{k('owes')}</p>
          <b className="block text-phone-title1 font-bold leading-9 tabular-nums text-text-primary" data-clarity-mask="true">{money(row.owed)}</b>
          <LateWord days={row.daysLate} t={t} />
        </div>
        {siblings.length > 0 && (
          <div>
            <p className="m-0 mb-1.5 text-phone-footnote text-text-secondary">{k('family')}</p>
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {siblings.map((s) => (
                <li key={s.studentId} className="flex items-center gap-3 text-sm">
                  <Avatar decorative name={s.studentName || '?'} size="sm" src={personPicture('student', s.studentId)} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-text-primary" data-clarity-mask="true">{s.studentName}</span>
                    {s.gradeLevel && <small className="block text-phone-footnote text-text-secondary">{gradeLabel(s.gradeLevel)}</small>}
                  </span>
                  {owedBy.has(s.studentId) && <span className="tabular-nums text-text-primary" data-clarity-mask="true">{money(owedBy.get(s.studentId) ?? 0)}</span>}
                </li>
              ))}
            </ul>
          </div>
        )}
        <QuickLookFacts
          facts={[
            ...(a.oldestDueDate ? [{ term: k('oldest'), value: k('oldestValue', { date: day(a.oldestDueDate) }) }] : []),
            { term: k('lastPaid'), value: a.lastPaymentDate ? day(a.lastPaymentDate) : <Quiet>{k('never')}</Quiet> },
            { term: k('plan'), value: planWords(a, day, t).text },
            { term: k('lastContact'), value: lastContact(a, day, t) },
            {
              term: k('guardian'),
              value: guardian ? (
                <span data-clarity-mask="true">
                  {guardian.name}
                  {guardian.phone && (
                    <>
                      {' · '}
                      <a href={telHref(guardian.phone)} aria-label={t('accountsTable.call', { name: guardian.name })} className="-my-1 inline-block whitespace-nowrap py-1 tabular-nums text-tint-ink no-underline hover:underline">
                        {guardian.phone}
                      </a>
                    </>
                  )}
                </span>
              ) : (
                <Quiet>{t('accountsTable.noGuardian')}</Quiet>
              ),
            },
          ]}
        />
      </div>
    </QuickLookCard>
  )
}
