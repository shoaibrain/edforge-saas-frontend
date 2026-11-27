/**
 * The Staff band: On staff (working, away, suspended), Set up to work (and
 * how many can't sign in), and the to-do flags. Every figure comes from the
 * same roster rows as the list, so the band and the list always agree.
 */
import type { ReactNode } from 'react'
import { useTranslation } from '@edforge/i18n'
import { localDigits } from '@edforge/date-utils'
import { Flag, PulseBand, PulseSection, StackBar, type PulseTone } from '@edforge/ui'
import { FLAGS, type RosterCounts, type StaffFlag } from '../../lib/people'

const FLAG_TONE: Record<StaffFlag, PulseTone> = { leftlogin: 'red', nologin: 'gold', invited: 'blue', noroom: 'violet', nophone: 'orange' }

export function StaffBand({ counts, loading, flag, onFlag, head, actions }: {
  counts: RosterCounts
  loading: boolean
  flag?: StaffFlag
  onFlag: (flag: StaffFlag) => void
  head?: ReactNode
  actions?: ReactNode
}) {
  const { t, i18n } = useTranslation('people')
  const n = (v: number) => (loading ? '—' : localDigits(v, i18n.language))
  return (
    <PulseBand label={t('staffList.band.label')} head={head}>
      <PulseSection tone="orange" label={t('staffList.band.onStaff')} value={n(counts.onStaff)} unit={t('staffList.band.workingToday', { count: counts.working, n: n(counts.working) })}>
        <StackBar
          label={t('staffList.band.onStaffBar', { working: counts.working, away: counts.away, suspended: counts.suspended })}
          parts={[{ value: counts.working, tone: 'done' }, { value: counts.away, tone: 'blue' }, { value: counts.suspended, tone: 'red' }]}
        />
        <span className="text-xs text-[rgb(var(--text-tertiary))]">{t('staffList.band.onStaffKey', { away: n(counts.away), suspended: n(counts.suspended), left: n(counts.left) })}</span>
      </PulseSection>
      <PulseSection tone="teal" label={t('staffList.band.setUp')} value={n(counts.setUp)} unit={t('staffList.band.ofOnStaff', { n: n(counts.onStaff) })}>
        <StackBar label={t('staffList.band.setUpBar', { ready: counts.setUp, missing: counts.onStaff - counts.setUp })} parts={[{ value: counts.setUp, tone: 'done' }, { value: counts.onStaff - counts.setUp, tone: 'part' }]} />
        <span className="text-xs text-[rgb(var(--text-tertiary))]">{t('staffList.band.cantSignIn', { count: counts.cantSignIn, n: n(counts.cantSignIn) })}</span>
      </PulseSection>
      <PulseSection tone="gold" label={t('staffList.band.todo')} action={actions}>
        <span className="flex flex-wrap gap-2" role="group" aria-label={t('staffList.band.todo')}>
          {FLAGS.filter((f) => counts.flags[f] > 0 || flag === f).map((f) => (
            <Flag key={f} tone={FLAG_TONE[f]} count={counts.flags[f]} label={t(`flags.${f}`, { count: counts.flags[f] })} pressed={flag === f} onClick={() => onFlag(f)} />
          ))}
          {!loading && FLAGS.every((f) => counts.flags[f] === 0) && <span className="text-sm text-[rgb(var(--text-secondary))]">{t('staffList.band.allClear')}</span>}
        </span>
      </PulseSection>
    </PulseBand>
  )
}
