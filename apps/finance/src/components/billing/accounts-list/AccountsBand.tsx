/**
 * The Student accounts band: what is owed now by how late, previous dues
 * apart, from the owed model (`owedSummary` of the year's dashboard summary,
 * the figures Finance and Today show), and how many children owe, from the
 * accounts summary (S4-07). No figure is counted from the rows loaded. The
 * page's title, its day and its actions sit in the page head above (S7-08).
 */
import { useTranslation } from '@edforge/i18n'
import { Figure, PulseBand, PulseSection, StackBar } from '@edforge/ui'
import type { OwedSummary } from '@edforge/finance-services'
import type { StudentAccountSummary } from '@edforge/types'

const TOP_GRADES = 3

export function AccountsBand({ owed, accounts, extras, money, short, loading }: {
  /** The owed model; null while the year's summary is read. */
  owed: OwedSummary | null
  /** Children who owe, of all (the accounts summary); null when it is not in or is partial. */
  accounts: { owing: number; total: number } | null
  /** edforge#1768: paid-ahead money and owed by grade, when the server sends them. */
  extras?: Pick<StudentAccountSummary, 'advances' | 'byGrade'> | null
  money: (n: number) => string
  short: (n: number) => string
  loading: boolean
}) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`accountsList.${key}`, o)
  const o = owed?.ok ? owed : null
  const ages = o
    ? [
        { id: 'notDue', value: o.notDue.amount, tone: 'rest' as const },
        { id: 'd1_30', value: o.lateAges['1-30'].amount, tone: 'part' as const },
        { id: 'd31_60', value: o.lateAges['31-60'].amount, tone: 'part' as const },
        { id: 'd60plus', value: o.lateAges['60+'].amount, tone: 'red' as const },
        { id: 'previous', value: o.previousDues?.amount ?? 0, tone: 'violet' as const },
      ]
    : []
  const advances = extras?.advances && extras.advances.amount > 0 ? extras.advances : null
  const grades = (extras?.byGrade ?? []).filter((g) => g.owed > 0).sort((a, b) => b.owed - a.owed).slice(0, TOP_GRADES)
  return (
    <PulseBand label={k('band')}>
      <PulseSection
        tone="red"
        label={k('owed.label')}
        value={loading || !o ? '—' : <Figure name="owed" value={o.owed}>{money(o.owed)}</Figure>}
        unit={accounts ? k('owed.unit', { count: accounts.owing, total: accounts.total }) : undefined}
        caption={loading ? undefined : owed && !owed.ok ? t(`overviewPage.owedModel.${owed.reason}`) : o ? (
          <span className="flex flex-wrap gap-x-3 gap-y-1">
            {ages.map((a) => <span key={a.id}>{k(`owed.${a.id}`)} <b className="tabular-nums text-[rgb(var(--text-primary))]">{short(a.value)}</b></span>)}
          </span>
        ) : undefined}
      >
        {o && (
          <>
            <StackBar label={ages.map((a) => `${k(`owed.${a.id}`)} ${money(a.value)}`).join(', ')} parts={ages.map((a) => ({ value: a.value, tone: a.tone }))} />
            <span className="mt-1 block text-xs text-[rgb(var(--text-tertiary))]">{k('owed.note')}</span>
          </>
        )}
      </PulseSection>
      {grades.length > 0 && (
        <PulseSection
          tone="orange"
          label={k('byGrade.label')}
          caption={
            <span className="flex flex-col gap-y-1">
              {grades.map((g) => (
                <span key={g.gradeLevel}>
                  {g.gradeLevel} <b className="tabular-nums text-[rgb(var(--text-primary))]">{short(g.owed)}</b>
                  {g.late > 0 && <span className="text-[rgb(var(--text-tertiary))]"> {k('byGrade.late', { amount: short(g.late) })}</span>}
                </span>
              ))}
            </span>
          }
        />
      )}
      {advances && (
        <PulseSection
          tone="teal"
          label={k('advances.label')}
          value={money(advances.amount)}
          unit={k('advances.unit', { count: advances.accounts })}
        />
      )}
    </PulseBand>
  )
}
