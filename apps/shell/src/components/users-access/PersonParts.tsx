/**
 * The pieces of a Users & Access row, shared by the table sheet and the
 * quick look: their school roles, the account badge and note, and the last
 * sign-in.
 */

import type { AccountStatus } from '@aibrains/shared-types'
import { formatSchoolDate, schoolDateParts } from '@edforge/date-utils'
import { cn } from '@edforge/ui'
import { accountNote, roleChips, roleChipText, type RoleChip, type SchoolNameOf, type Translate } from '@/lib/users-access'
import type { UserListItem } from '@/services/users.service'

const BADGE: Record<AccountStatus, { pill: string; dot: string }> = {
  active: { pill: 'bg-[rgb(var(--state-success-bg))] text-[rgb(var(--state-success-fg))]', dot: 'bg-[rgb(var(--state-success-border))]' },
  invited: { pill: 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]', dot: 'bg-[rgb(var(--tint))]' },
  expired: { pill: 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]', dot: 'bg-[rgb(var(--state-warning-border))]' },
  disabled: { pill: 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]', dot: 'bg-[rgb(var(--text-tertiary))]' },
}

// A school's name can take two lines; a fully round chip that wraps turns into a tall pill.
const CHIP = 'inline-flex min-h-6 items-center rounded-lg px-2.5 py-1 text-xs font-medium'

const CHIP_TONE: Record<RoleChip['kind'], string> = {
  role: 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]',
  everySchool: 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]',
  none: 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]',
}

export function SchoolRoleChips({ user, t, schoolName }: { user: UserListItem; t: Translate; schoolName: SchoolNameOf }) {
  return (
    <span className="flex min-w-32 flex-wrap xl:min-w-44 gap-1.5">
      {roleChips(user).map((chip) => (
        <span key={chip.kind === 'role' ? `${chip.schoolId}:${chip.role}` : chip.kind} className={cn(CHIP, CHIP_TONE[chip.kind])}>
          {roleChipText(chip, t, schoolName)}
        </span>
      ))}
    </span>
  )
}

export function AccountPill({ status, t }: { status: AccountStatus; t: Translate }) {
  const badge = BADGE[status] ?? BADGE.disabled
  return (
    <span className={cn('inline-flex h-6 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-xs font-semibold', badge.pill)}>
      <i className={cn('block h-1.5 w-1.5 rounded-full', badge.dot)} aria-hidden="true" />
      {t(`usersAccess.account.${status}`)}
    </span>
  )
}

export function AccountBadge({ user, t, language }: { user: UserListItem; t: Translate; language: string }) {
  const note = accountNote(user)
  return (
    <span className="flex flex-col items-start gap-1">
      <AccountPill status={user.accountStatus} t={t} />
      <span className="text-xs text-[rgb(var(--text-secondary))]">
        {'date' in note
          ? t(`usersAccess.note.${note.key}`, { date: formatSchoolDate(note.date, 'monthDay', { language }) })
          : t(`usersAccess.note.${note.key}`)}
      </span>
    </span>
  )
}

import { formatSchoolTime, useSchoolSettings } from '@edforge/date-utils'
import { usePresenceTick } from '@/hooks/usePresence'
import { presenceLabel, type PresenceBand } from '@/lib/presence'

/** A date BS first with AD beneath (on a Bikram Sambat workspace); nothing for an empty value. */
export function DateStack({ at, language, className }: { at?: string; language: string; className?: string }) {
  const parts = schoolDateParts(at, 'medium', { secondary: true, language })
  if (!parts) return null
  return (
    <span className={cn('flex flex-col gap-0.5', className)}>
      <span className="whitespace-nowrap text-[rgb(var(--text-primary))]">{parts.primary}</span>
      {parts.secondary && <span className="whitespace-nowrap text-xs text-[rgb(var(--text-tertiary))]">{parts.secondary}</span>}
    </span>
  )
}

export function PresenceLabelCell({
  user,
  presence,
  t,
  language,
  wrap,
}: {
  user: Pick<UserListItem, 'accountStatus' | 'lastLoginAt' | 'lastSeenAt' | 'lastInvitedAt' | 'createdAt'>
  presence?: { lastSeenAt?: string; band?: PresenceBand; coarse?: boolean }
  t: Translate
  language: string
  /** A table column wraps the words to fit; a phone row cuts them with an ellipsis. */
  wrap?: boolean
}) {
  const now = usePresenceTick()
  const settings = useSchoolSettings()
  const lastSeenAt = presence?.lastSeenAt ?? user.lastSeenAt ?? user.lastLoginAt
  const res = presenceLabel({
    lastSeenAt,
    coarse: presence?.coarse,
    band: presence?.band,
    now,
    language,
    calendar: settings?.calendarSystem,
    timeZone: settings?.timezone,
    accountStatus: user.accountStatus,
    lastInvitedAt: user.lastInvitedAt,
    createdAt: user.createdAt,
  })
  const tooltip =
    !presence?.coarse && lastSeenAt && schoolDateParts(lastSeenAt)
      ? `${formatSchoolDate(lastSeenAt, 'medium', { language, calendar: settings?.calendarSystem, timeZone: settings?.timezone })}, ${formatSchoolTime(lastSeenAt, { language, timeZone: settings?.timezone })}`
      : undefined

  if (res.kind === 'older' && res.dateParts) {
    return (
      <span title={tooltip}>
        <DateStack at={lastSeenAt} language={language} />
      </span>
    )
  }

  const text = res.key ? t(`usersAccess.presence.${res.key}`, res.values) : (res.text ?? t('usersAccess.presence.never'))
  return (
    <span title={tooltip} className={cn('inline-flex min-w-0 max-w-full items-center gap-1.5 text-sm', res.isOnline ? 'font-medium text-[rgb(var(--text-primary))]' : 'text-[rgb(var(--text-secondary))]')}>
      {res.isOnline && <i className="block h-2 w-2 shrink-0 rounded-full bg-[rgb(var(--state-success-border))]" aria-hidden="true" />}
      <span className={cn('min-w-0', !wrap && 'truncate')}>{text}</span>
    </span>
  )
}
