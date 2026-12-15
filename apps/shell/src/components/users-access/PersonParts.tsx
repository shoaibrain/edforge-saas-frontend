/**
 * The pieces of a Users & Access row, shared by the list and the cards: the
 * person, their school roles, the account badge and note, the last sign-in,
 * and the row's actions.
 */

import { Menu, MenuButton, MenuItem, MenuItems } from '@headlessui/react'
import { MailX, MoreHorizontal, UserCheck, UserCog, UserX, type LucideIcon } from 'lucide-react'
import type { AccountStatus } from '@aibrains/shared-types'
import { formatSchoolDate, schoolDateParts } from '@edforge/date-utils'
import { Avatar, Button, cn, focusRing } from '@edforge/ui'
import { personPicture } from '@edforge/ui/avatar'
import {
  PERSON_DRAWER_ID,
  accountNote,
  inviteActionOf,
  personName,
  roleChips,
  roleChipText,
  rowActionsOf,
  type RoleChip,
  type RowAction,
  type SchoolNameOf,
  type Translate,
} from '@/lib/users-access'
import type { UserListItem } from '@/services/users.service'

const BADGE: Record<AccountStatus, { pill: string; dot: string }> = {
  active: { pill: 'bg-[rgb(var(--state-success-bg))] text-[rgb(var(--state-success-fg))]', dot: 'bg-[rgb(var(--state-success-border))]' },
  invited: { pill: 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]', dot: 'bg-[rgb(var(--tint))]' },
  expired: { pill: 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]', dot: 'bg-[rgb(var(--state-warning-border))]' },
  disabled: { pill: 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]', dot: 'bg-[rgb(var(--text-tertiary))]' },
}

const CHIP = 'inline-flex min-h-6 items-center rounded-full px-2.5 py-1 text-xs font-medium'

/** The person's avatar, name and email, as the button that opens their drawer. */
export function PersonCell({ user, open, onOpen }: { user: UserListItem; open: boolean; onOpen: (user: UserListItem) => void }) {
  const name = personName(user)
  return (
    <button
      type="button"
      data-person-open={user.userId}
      aria-expanded={open}
      aria-controls={open ? PERSON_DRAWER_ID : undefined}
      onClick={() => onOpen(user)}
      className={cn('flex w-full min-w-0 items-center gap-3 rounded-lg text-left', focusRing)}
    >
      <Avatar name={name} src={personPicture('user', user.userId, user.avatarUrl)} size="sm" className="flex-shrink-0" aria-hidden />
      <span className="flex min-w-0 flex-col">
        <span className="truncate font-semibold text-[rgb(var(--text-primary))]">{name}</span>
        <span className="truncate text-xs text-[rgb(var(--text-secondary))]" title={user.email}>{user.email}</span>
      </span>
    </button>
  )
}

const CHIP_TONE: Record<RoleChip['kind'], string> = {
  role: 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]',
  everySchool: 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]',
  none: 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]',
}

export function SchoolRoleChips({ user, t, schoolName }: { user: UserListItem; t: Translate; schoolName: SchoolNameOf }) {
  return (
    <span className="flex flex-wrap gap-1.5">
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
}: {
  user: Pick<UserListItem, 'accountStatus' | 'lastLoginAt' | 'lastSeenAt' | 'lastInvitedAt' | 'createdAt'>
  presence?: { lastSeenAt?: string; band?: PresenceBand; coarse?: boolean }
  t: Translate
  language: string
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
    <span title={tooltip} className={cn('inline-flex items-center gap-1.5 text-sm', res.isOnline ? 'font-medium text-[rgb(var(--text-primary))]' : 'text-[rgb(var(--text-secondary))]')}>
      {res.isOnline && <i className="block h-2 w-2 shrink-0 rounded-full bg-[rgb(var(--state-success-border))]" aria-hidden="true" />}
      <span>{text}</span>
    </span>
  )
}

export function LastSignIn({ at, t, language }: { at?: string; t: Translate; language: string }) {
  if (!schoolDateParts(at)) return <span className="text-[rgb(var(--text-secondary))]">{t('usersAccess.presence.never')}</span>
  return <DateStack at={at} language={language} />
}

const MENU_ITEM =
  'flex h-9 w-full items-center gap-2 rounded-lg px-2.5 text-left text-sm data-[focus]:bg-[rgb(var(--background-tertiary))] data-[disabled]:cursor-not-allowed data-[disabled]:opacity-40'

const ROW_ACTION: Record<RowAction, { icon: LucideIcon; danger?: boolean }> = {
  changeRole: { icon: UserCog },
  disable: { icon: UserX, danger: true },
  enable: { icon: UserCheck },
  cancelInvite: { icon: MailX, danger: true },
}

export function PersonActions({
  user,
  isSelf,
  isLastAdmin = false,
  sending,
  t,
  onInvite,
  onAction,
}: {
  user: UserListItem
  isSelf: boolean
  /** The last active organization admin: their role and account stay as they are. */
  isLastAdmin?: boolean
  sending: boolean
  t: Translate
  onInvite: (user: UserListItem) => void
  onAction: (user: UserListItem, action: RowAction) => void
}) {
  const invite = inviteActionOf(user.accountStatus)
  const name = personName(user)

  return (
    <span className="flex items-center justify-end gap-1.5">
      {invite && (
        <Button variant="outline" size="sm" isLoading={sending} onClick={() => onInvite(user)}>
          {t(`usersAccess.actions.${invite}`)}
        </Button>
      )}
      <Menu as="div" className="relative">
        <MenuButton
          aria-label={t('usersAccess.actions.moreFor', { name })}
          className={cn('grid h-8 w-8 place-items-center rounded-lg text-[rgb(var(--text-tertiary))] hover:bg-[rgb(var(--background-tertiary))] hover:text-[rgb(var(--text-primary))]', focusRing)}
        >
          <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
        </MenuButton>
        <MenuItems
          anchor="bottom end"
          className="z-50 flex min-w-48 flex-col gap-0.5 rounded-xl bg-[rgb(var(--background-elevated))] p-1.5 shadow-popover ring-1 ring-[rgb(var(--border-primary)/0.3)] [--anchor-gap:4px] focus:outline-none"
        >
          {rowActionsOf(user, isSelf, isLastAdmin).map(({ action, disabled }) => {
            const { icon: Icon, danger } = ROW_ACTION[action]
            return (
              <MenuItem key={action} disabled={disabled}>
                <button
                  type="button"
                  onClick={() => onAction(user, action)}
                  className={cn(MENU_ITEM, danger ? 'text-[rgb(var(--state-danger-fg))]' : 'text-[rgb(var(--text-primary))]')}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {t(`usersAccess.actions.${action}`)}
                </button>
              </MenuItem>
            )
          })}
        </MenuItems>
      </Menu>
    </span>
  )
}
