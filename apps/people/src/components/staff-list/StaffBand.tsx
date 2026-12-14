/**
 * The Staff band, as on the canvas: Working today, Logins and the kit's one
 * To fix column (P-2 Staff board, #790 S8-03): each flag applies `?flag=`,
 * and a flag whose count is not known yet is left out. The page head above it carries the title (Staff · everyone who works
 * here · today), Export and Add staff (S7-08). Every figure comes from the
 * same roster rows as the list.
 */
import { useTranslation } from '@edforge/i18n'
import { localDigits } from '@edforge/date-utils'
import { PulseBand, PulseSection, StackBar, TodoCards, type PulseTone } from '@edforge/ui'
import { FLAGS, type RosterCounts, type StaffFlag } from '../../lib/people'
import { HeadLink, Legend } from '../people-ui/kit'

const FLAG_TONE: Record<StaffFlag, PulseTone> = { leftlogin: 'red', nologin: 'gold', invited: 'blue', noroom: 'violet', nophone: 'orange' }

export function StaffBand({ counts, loading, closed = false, flag, onFlag, onSeeAway }: {
  counts: RosterCounts
  loading: boolean
  closed?: boolean
  flag?: StaffFlag
  onFlag: (flag: StaffFlag) => void
  onSeeAway: () => void
}) {
  const { t, i18n } = useTranslation('people')
  const n = (v: number) => (loading ? '—' : localDigits(v, i18n.language))
  const l = counts.login
  return (
    <PulseBand label={t('staffList.band.label')}>
      <PulseSection
        tone="teal"
        label={t('staffList.band.workingToday2')}
        value={closed && !loading ? '—' : n(counts.working)}
        unit={closed && !loading ? t('staffList.band.noSchoolToday') : t('staffList.band.ofOnStaff2', { n: n(counts.onStaff) })}
        caption={t('staffList.band.leftThisYear', { count: counts.leftThisYear, n: n(counts.leftThisYear) })}
        action={<HeadLink onClick={onSeeAway}>{t('staffList.band.seeAway')}</HeadLink>}
      >
        <StackBar
          label={t('staffList.band.onStaffBar', { working: counts.working, away: counts.away, suspended: counts.suspended })}
          parts={[{ value: counts.working, tone: 'done' }, { value: counts.away, tone: 'blue' }, { value: counts.suspended, tone: 'red' }]}
        />
        <Legend
          items={[
            { tone: 'teal', label: t('chips.working'), count: n(counts.working) },
            { tone: 'blue', label: t('chips.leave'), count: n(counts.away) },
            { tone: 'red', label: t('chips.suspended'), count: n(counts.suspended) },
          ]}
        />
      </PulseSection>
      <PulseSection tone="blue" label={t('peopleOverview.logins')} value={n(l.active)} unit={t('staffList.band.canSignIn', { n: n(counts.onStaff) })} caption={t('staffList.band.loginWhy')}>
        <StackBar
          label={t('peopleOverview.loginBar', { active: n(l.active), invited: n(l.invited), none: n(l.none), disabled: n(l.disabled) })}
          parts={[{ value: l.active, tone: 'done' }, { value: l.invited, tone: 'blue' }, { value: l.none, tone: 'rest' }, { value: l.disabled, tone: 'red' }]}
        />
        <Legend
          items={[
            { tone: 'teal', label: t('login.active'), count: n(l.active) },
            { tone: 'blue', label: t('login.invited'), count: n(l.invited) },
            { tone: 'rest', label: t('login.none'), count: n(l.none) },
            { tone: 'red', label: t('login.disabled'), count: n(l.disabled) },
          ]}
        />
      </PulseSection>
      <TodoCards
        variant="fix"
        items={FLAGS.map((f) => ({ id: f, tone: FLAG_TONE[f], count: loading ? null : counts.flags[f], label: t(`flags.${f}`, { count: counts.flags[f] }), filter: { key: 'flag' as const, value: f } }))}
        active={flag ? { flag } : undefined}
        onApply={(_, value) => onFlag((value ?? flag) as StaffFlag)}
      />
    </PulseBand>
  )
}
