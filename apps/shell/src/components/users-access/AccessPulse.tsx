/**
 * Users & access pulse band (board: People, Signed in in the last 30 days,
 * To check). Totals come from the census of `GET /users`; when the list is
 * longer than the census reads (or the read failed), each total shows "—"
 * with the reason, never a partial number.
 */
import { formatSchoolDate, formatSchoolTime } from '@edforge/date-utils'
import { PulseBand, PulseSection } from '@edforge/ui'
import { CheckFlag, ShareBar } from '@/components/settings/PulseParts'
import { COUNT_PAGE_CAP, LIST_PAGE_LIMIT, RECENT_DAYS, type AccountCensus, type Translate } from '@/lib/users-access'

export function AccessPulse({ census, t, language, tenantName }: { census: AccountCensus; t: Translate; language: string; tenantName: string | null }) {
  const counted = census.kind === 'counted' ? census : null
  const counts = counted?.counts ?? null
  const recent = counted?.recent
  const notCounted = <span aria-label={t('usersAccess.pulse.notCounted')}>—</span>
  const reason =
    census.kind === 'capped'
      ? t('usersAccess.pulse.capped', { cap: COUNT_PAGE_CAP * LIST_PAGE_LIMIT })
      : census.kind === 'unavailable'
        ? t('usersAccess.pulse.unavailable')
        : census.kind === 'loading'
          ? t('usersAccess.pulse.loading')
          : undefined
  const breakdown = counts
    ? t('usersAccess.pulse.breakdown', { active: counts.active, invited: counts.invited, expired: counts.expired, disabled: counts.disabled })
    : undefined
  const latest = recent?.latest
    ? t('usersAccess.pulse.latest', {
        name: recent.latest.name,
        when: `${formatSchoolDate(recent.latest.at, 'medium', { language })}, ${formatSchoolTime(recent.latest.at, { language })}`,
      })
    : recent
      ? t('usersAccess.pulse.noneRecent', { days: RECENT_DAYS })
      : undefined
  const toCheck = !!counts && counts.expired + counts.invited > 0

  return (
    <PulseBand
      label={t('usersAccess.pulse.label')}
      head={
        <>
          {tenantName && <b className="font-semibold text-[rgb(var(--text-primary))]">{tenantName}</b>}
          <span>· {counts ? t('usersAccess.pulse.head', { count: counts.people }) : t('usersAccess.pulse.headUncounted')}</span>
        </>
      }
    >
      <PulseSection tone="teal" label={t('usersAccess.pulse.people')} value={counts ? counts.people : notCounted} unit={counts ? t('usersAccess.pulse.peopleSub') : reason} caption={breakdown}>
        {counts && (
          <ShareBar
            label={breakdown!}
            parts={[
              { value: counts.active, className: 'bg-[rgb(var(--state-success-border))]' },
              { value: counts.invited, className: 'bg-[rgb(var(--tint))]' },
              { value: counts.expired, className: 'bg-[rgb(var(--state-warning-border))]' },
              { value: counts.disabled, className: 'bg-[rgb(var(--border-primary))]' },
            ]}
          />
        )}
      </PulseSection>
      <PulseSection
        tone="teal"
        label={t('usersAccess.pulse.recent', { days: RECENT_DAYS })}
        value={recent ? recent.count : notCounted}
        unit={counts ? t('usersAccess.pulse.recentOf', { count: counts.people }) : undefined}
        caption={latest}
      />
      <PulseSection tone="orange" label={t('usersAccess.pulse.check')} caption={counts && !toCheck ? t('usersAccess.pulse.checkNone') : undefined}>
        {toCheck && (
          <span className="flex flex-wrap gap-2">
            {counts.expired > 0 && (
              <CheckFlag to="/settings/access" search={(prev) => ({ ...prev, account: 'expired', person: undefined })} tone="gold">
                <b className="text-base font-bold tabular-nums">{counts.expired}</b>
                {t('usersAccess.pulse.expiredFlag', { count: counts.expired })}
              </CheckFlag>
            )}
            {counts.invited > 0 && (
              <CheckFlag to="/settings/access" search={(prev) => ({ ...prev, account: 'invited', person: undefined })} tone="gold">
                <b className="text-base font-bold tabular-nums">{counts.invited}</b>
                {t('usersAccess.pulse.invitedFlag', { count: counts.invited })}
              </CheckFlag>
            )}
          </span>
        )}
      </PulseSection>
    </PulseBand>
  )
}
