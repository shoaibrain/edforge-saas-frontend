/**
 * The pieces of a Users & Access row, shared by the list and the cards: the
 * person, their school roles, the account badge and note, the last sign-in,
 * and the row's actions.
 */

import { Menu, MenuButton, MenuItem, MenuItems } from '@headlessui/react'
import { MoreHorizontal, ShieldAlert, Trash2, UserCheck, UserCog, UserX } from 'lucide-react'
import type { ReactNode } from 'react'
import type { AccountStatus } from '@aibrains/shared-types'
import { formatSchoolDate, schoolDateParts } from '@edforge/date-utils'
import { Avatar, Button, cn, focusRing } from '@edforge/ui'
import { PERSON_DRAWER_ID, accountNote, inviteActionOf, personName, roleChips, roleChipText, type RoleChip, type SchoolNameOf, type Translate } from '@/lib/users-access'
import type { UserListItem } from '@/services/users.service'

export type AccountAction = 'activate' | 'deactivate' | 'suspend' | 'delete'

const BADGE: Record<AccountStatus, { pill: string; dot: string }> = {
  active: { pill: 'bg-[rgb(var(--crayon-teal-soft))] text-[rgb(var(--crayon-teal-ink))]', dot: 'bg-[rgb(var(--crayon-teal))]' },
  invited: { pill: 'bg-[rgb(var(--crayon-blue-soft))] text-[rgb(var(--crayon-blue-ink))]', dot: 'bg-[rgb(var(--crayon-blue))]' },
  expired: { pill: 'bg-[rgb(var(--crayon-gold-soft))] text-[rgb(var(--crayon-gold-ink))]', dot: 'bg-[rgb(var(--crayon-gold))]' },
  disabled: { pill: 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]', dot: 'bg-[rgb(var(--text-tertiary))]' },
}

const CHIP = 'inline-flex h-6 items-center whitespace-nowrap rounded-full px-2.5 text-xs font-medium'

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
      <Avatar name={name} src={user.avatarUrl} size="sm" className="flex-shrink-0" aria-hidden />
      <span className="flex min-w-0 flex-col">
        <span className="truncate font-semibold text-[rgb(var(--text-primary))]">{name}</span>
        <span className="truncate text-xs text-[rgb(var(--text-secondary))]" title={user.email}>{user.email}</span>
      </span>
    </button>
  )
}

const CHIP_TONE: Record<RoleChip['kind'], string> = {
  role: 'bg-[rgb(var(--crayon-violet-soft))] text-[rgb(var(--crayon-violet-ink))]',
  everySchool: 'bg-[rgb(var(--crayon-teal-soft))] text-[rgb(var(--crayon-teal-ink))]',
  none: 'bg-[rgb(var(--crayon-gold-soft))] text-[rgb(var(--crayon-gold-ink))]',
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

export function LastSignIn({ at, t, language }: { at?: string; t: Translate; language: string }) {
  if (!schoolDateParts(at)) return <span className="text-[rgb(var(--text-secondary))]">{t('usersAccess.lastSignIn.never')}</span>
  return <DateStack at={at} language={language} />
}

const MENU_ITEM =
  'flex h-9 w-full items-center gap-2 rounded-lg px-2.5 text-left text-sm data-[focus]:bg-[rgb(var(--background-tertiary))] data-[disabled]:cursor-not-allowed data-[disabled]:opacity-40'

export function PersonActions({
  user,
  isSelf,
  sending,
  t,
  onInvite,
  onChangeRole,
  onAccountAction,
}: {
  user: UserListItem
  isSelf: boolean
  sending: boolean
  t: Translate
  onInvite: (user: UserListItem) => void
  onChangeRole: (user: UserListItem) => void
  onAccountAction: (user: UserListItem, action: AccountAction) => void
}) {
  const invite = inviteActionOf(user.accountStatus)
  const name = personName(user)
  const items: { key: string; label: string; icon: ReactNode; tone?: string; disabled?: boolean; onClick: () => void }[] = [
    { key: 'role', label: t('usersAccess.actions.changeRole'), icon: <UserCog className="h-4 w-4" aria-hidden="true" />, disabled: isSelf, onClick: () => onChangeRole(user) },
  ]
  if (user.status !== 'active') {
    items.push({ key: 'activate', label: t('usersAccess.actions.activate'), icon: <UserCheck className="h-4 w-4" aria-hidden="true" />, tone: 'text-[rgb(var(--state-success-fg))]', onClick: () => onAccountAction(user, 'activate') })
  }
  if (user.status === 'active' && !isSelf) {
    items.push({ key: 'deactivate', label: t('usersAccess.actions.deactivate'), icon: <UserX className="h-4 w-4" aria-hidden="true" />, tone: 'text-[rgb(var(--state-warning-fg))]', onClick: () => onAccountAction(user, 'deactivate') })
  }
  if (user.status !== 'suspended' && !isSelf) {
    items.push({ key: 'suspend', label: t('usersAccess.actions.suspend'), icon: <ShieldAlert className="h-4 w-4" aria-hidden="true" />, tone: 'text-[rgb(var(--state-danger-fg))]', onClick: () => onAccountAction(user, 'suspend') })
  }
  items.push({ key: 'delete', label: t('usersAccess.actions.delete'), icon: <Trash2 className="h-4 w-4" aria-hidden="true" />, tone: 'text-[rgb(var(--state-danger-fg))]', disabled: isSelf, onClick: () => onAccountAction(user, 'delete') })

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
          {items.map((item) => (
            <MenuItem key={item.key} disabled={item.disabled}>
              <button type="button" onClick={item.onClick} className={cn(MENU_ITEM, item.tone ?? 'text-[rgb(var(--text-primary))]')}>
                {item.icon}
                {item.label}
              </button>
            </MenuItem>
          ))}
        </MenuItems>
      </Menu>
    </span>
  )
}
