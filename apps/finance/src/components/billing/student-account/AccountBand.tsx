/**
 * An account's band: what is owed now by how late (previous dues apart),
 * this year's billed against collected, and what to check before taking
 * money (fees billed twice, 60+ days late, owed but never paid).
 */
import { useTranslation } from '@edforge/i18n'
import { Flag, PulseBand, PulseSection, StackBar } from '@edforge/ui'
import type { StudentAccount } from '@edforge/types'
import type { AccountFigures } from './account-model'

const TONE = { repeats: 'violet', over60: 'red', never_paid: 'orange' } as const
const TARGET = { repeats: 'account-repeats', over60: 'account-owed', never_paid: 'account-owed' } as const

export function AccountBand({ account, figures, money, short, yearName, todayLabel }: {
  account: StudentAccount
  /** Null while the invoices are loading or failed. */
  figures: AccountFigures | null
  money: (n: number) => string
  short: (n: number) => string
  yearName?: string
  todayLabel: string
}) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`accountPage.band.${key}`, o)
  const a = figures?.age
  const inCredit = account.balance < 0
  const ages = a ? [
    { id: 'notDue', value: a.notDue, tone: 'rest' as const },
    { id: 'd1_30', value: a.d1_30, tone: 'part' as const },
    { id: 'd31_60', value: a.d31_60, tone: 'part' as const },
    { id: 'd60plus', value: a.d60plus, tone: 'red' as const },
    { id: 'previous', value: a.previousDues, tone: 'violet' as const },
  ] : []
  const y = figures?.year
  const go = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  return (
    <PulseBand label={k('label')} head={<span><b className="font-semibold text-[rgb(var(--text-primary))]">{k('head')}</b> · {todayLabel}</span>}>
      <PulseSection
        tone={inCredit ? 'teal' : 'red'}
        label={inCredit ? k('credit') : k('owed')}
        value={money(Math.abs(account.balance))}
        unit={a ? (a.oldestDaysLate > 0 ? k('late', { count: a.oldestDaysLate, amount: money(a.late) }) : k('noneLate')) : undefined}
        caption={a ? (
          <span className="flex flex-wrap gap-x-3 gap-y-1">
            {ages.filter((x) => x.value > 0).map((x) => <span key={x.id}>{t(`accountsList.owed.${x.id}`)} <b className="tabular-nums text-[rgb(var(--text-primary))]">{short(x.value)}</b></span>)}
          </span>
        ) : undefined}
      >
        {a && <StackBar label={ages.map((x) => `${t(`accountsList.owed.${x.id}`)} ${money(x.value)}`).join(', ')} parts={ages.map((x) => ({ value: x.value, tone: x.tone }))} />}
      </PulseSection>
      <PulseSection
        tone="teal"
        label={yearName ? k('year', { year: yearName }) : k('yearNone')}
        value={y ? money(y.paid) : '—'}
        unit={y ? k('paidOf', { billed: money(y.billed) }) : undefined}
        caption={y ? k('yearCaption', { count: y.invoices }) : undefined}
      >
        {y && <StackBar label={k('yearBar', { paid: money(y.paid), billed: money(y.billed) })} parts={[{ value: y.paid, tone: 'done' }, { value: Math.max(0, y.billed - y.paid), tone: 'red' }]} />}
      </PulseSection>
      <PulseSection tone="orange" label={k('check')} caption={figures && figures.checks.length === 0 ? k('checkNone') : undefined}>
        <span className="flex flex-wrap gap-2" role="group" aria-label={k('check')}>
          {figures?.checks.map((c) => (
            <Flag key={c} tone={TONE[c]} count={c === 'repeats' ? figures.repeats.count : c === 'over60' ? figures.over60 : 1} label={c === 'repeats' && !(figures.repeats.owed > 0) ? k('checks.repeatsPaid', { count: figures.repeats.count }) : k(`checks.${c}`, { amount: money(c === 'over60' ? figures.age.d60plus : figures.repeats.owed), ...(c === 'repeats' && { count: figures.repeats.count }) })} onClick={() => go(TARGET[c])} />
          ))}
        </span>
      </PulseSection>
    </PulseBand>
  )
}
