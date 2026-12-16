/**
 * Users & access pulse band (board: People, Signed in in the last 30 days,
 * To check). Totals come from the census of `GET /users`; when the list is
 * longer than the census reads (or the read failed), each total shows "—"
 * with the reason, never a partial number.
 */
import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { PulseBand, PulseSection } from '@edforge/ui'
import { cn } from '@/lib/utils'
import { isOnlineNow } from '@/lib/presence'
import { usePresenceTick } from '@/hooks/usePresence'
import type { PresenceSummaryItem } from '@/hooks/useUsers'
import { COUNT_PAGE_CAP, LIST_PAGE_LIMIT, type AccountCensus, type Translate } from '@/lib/users-access'

/** A share bar with its parts named for screen readers. */
function ShareBar({ parts, label }: { parts: { value: number; className: string }[]; label: string }) {
  const total = parts.reduce((n, p) => n + p.value, 0)
  return (
    <span {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })} className="flex h-2 gap-0.5 overflow-hidden rounded-full bg-[rgb(var(--background-tertiary))]">
      {total > 0 &&
        parts
          .filter((p) => p.value > 0)
          .map((p, i) => <span key={i} className={cn('block h-full grow basis-0', p.className)} style={{ flexGrow: p.value }} />)}
    </span>
  )
}

/** A "to check" chip that filters the list to what needs a look. */
function CheckFlag({ search, children }: { search: (prev: Record<string, unknown>) => Record<string, unknown>; children: ReactNode }) {
  return (
    <Link
      to="/settings/organization/access"
      search={search as never}
      className="inline-flex h-9 items-center gap-2 rounded-lg bg-[rgb(var(--state-warning-bg))] px-3 text-sm font-semibold text-[rgb(var(--state-warning-fg))] no-underline hover:shadow-[inset_0_0_0_1px_currentColor]"
    >
      {children}
    </Link>
  )
}

export function AccessPulse({
  census,
  presenceMap,
  t,
  tenantName,
}: {
  census: AccountCensus
  presenceMap?: ReadonlyMap<string, PresenceSummaryItem>
  t: Translate
  language?: string
  tenantName: string | null
}) {
  const now = usePresenceTick()
  const counted = census.kind === 'counted' ? census : null
  const counts = counted?.counts ?? null
  const summaryOnline = presenceMap && presenceMap.size > 0
    ? [...presenceMap.values()].filter((p) => isOnlineNow(p.lastSeenAt, now)).length
    : null
  const onlineCount = summaryOnline ?? counted?.onlineNow ?? null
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
  const toCheck = !!counts && counts.expired + counts.invited > 0

  return (
    <PulseBand
      label={t('usersAccess.pulse.label')}
      head={
        <>
          {tenantName && <b className="font-semibold text-[rgb(var(--text-primary))]">{tenantName}</b>}
          <span>
            {/* The dot separates the name from the count; with no name it led the line on its own. */}
            {tenantName && <span aria-hidden="true">· </span>}
            {counts ? t('usersAccess.pulse.head', { count: counts.people }) : t('usersAccess.pulse.headUncounted')}
          </span>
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
        label={t('usersAccess.pulse.onlineNow')}
        // Zero is said once, in words: "Only you right now", not "0 · 0 people · No one else is here".
        value={onlineCount === 0 ? undefined : onlineCount !== null ? onlineCount : notCounted}
        unit={onlineCount ? t('usersAccess.pulse.onlinePeople', { count: onlineCount }) : undefined}
        caption={onlineCount === 0 ? t('usersAccess.pulse.noneOnline') : undefined}
      />
      <PulseSection tone="orange" label={t('usersAccess.pulse.needsAttention')} caption={counts && !toCheck ? t('usersAccess.pulse.checkNone') : undefined}>
        {toCheck && (
          <span className="flex flex-wrap gap-2">
            {counts.expired > 0 && (
              <CheckFlag search={(prev) => ({ ...prev, account: 'expired', person: undefined })}>
                <b className="text-base font-bold tabular-nums">{counts.expired}</b>
                {t('usersAccess.pulse.expiredFlag', { count: counts.expired })}
              </CheckFlag>
            )}
            {counts.invited > 0 && (
              <CheckFlag search={(prev) => ({ ...prev, account: 'invited', person: undefined })}>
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
