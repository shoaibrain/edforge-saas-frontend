/**
 * People and access as a table sheet (FS-13, DT-6): the organization admin's
 * list of everyone who can sign in.
 *
 * - Brings them here: who can sign in, and who is still waiting to.
 * - They decide: whose invite to send again, whose access to change.
 * - Next: resend an invite from the row, or open the person.
 *
 * Person leads (face, name, email), then School roles, Account and Last
 * seen; School roles and Last seen step out while the person's quick look
 * is open. Account status is the presets (DT-1); Role, School and a school
 * role from the Roles page are dropdowns (D-17). The one inline action is
 * Resend or New invite on rows still waiting to sign in; changing a role,
 * disabling and cancelling an invitation live in the quick look.
 */
import type { ReactNode } from 'react'
import { abacSchoolRoleSchema } from '@aibrains/shared-types'
import { Button, Who, type SheetBulkAction, type TableSheet } from '@edforge/ui'
import { personPicture } from '@edforge/ui/avatar'
import { PhotoAvatar } from '@/components/people/PhotoAvatar'
import { ACCOUNT_STATUSES, GLOBAL_ROLES, USER_SEARCH_MAX_LENGTH, inviteActionOf, personName, type SchoolNameOf, type Translate } from '@/lib/users-access'
import type { UserListItem } from '@/services/users.service'
import type { PresenceSummaryItem } from '@/hooks/useUsers'
import { AccountBadge, PresenceLabelCell, SchoolRoleChips } from './PersonParts'

export interface AccessSheetContext {
  t: Translate
  language: string
  schoolName: SchoolNameOf
  schools: readonly { id: string; name: string }[]
  presenceMap?: ReadonlyMap<string, PresenceSummaryItem>
  /** A school role is filtering the list (the Roles page's "Held by N"): its pill shows so it can be cleared. */
  schoolRoleOn?: boolean
  /** The row's invite, when it still waits to sign in. */
  invite: (user: UserListItem) => ReactNode
  bulk: readonly SheetBulkAction<UserListItem>[]
  /** Names that more than one listed account carries. */
  namesakes?: ReadonlySet<string>
}

// A long name or address is cut short, or it holds the column wide and pushes the last columns off a narrow screen.
const cut = (text: string) => <span className="block max-w-40 truncate xl:max-w-60" title={text}>{text}</span>
const email = (u: UserListItem) => (u.email ? cut(u.email) : undefined)
const face = (u: UserListItem) => <PhotoAvatar name={personName(u)} photoUrl={u.photoUrl} src={personPicture('user', u.userId, u.avatarUrl)} size="md" className="flex-none" aria-hidden />

export function accessSheet({ t, language, schoolName, schools, presenceMap, schoolRoleOn, invite, bulk, namesakes }: AccessSheetContext): TableSheet<UserListItem> {
  const all = t('usersAccess.toolbar.all')
  const lastSeen = (u: UserListItem) => <PresenceLabelCell user={u} presence={presenceMap?.get(u.userId)} t={t} language={language} />
  return {
    id: 'settings.access.admin',
    job: {
      brings: 'Who can sign in, and who is still waiting to.',
      decides: 'Whose invite to send again, whose access to change.',
      next: 'Resend an invite from the row, or open the person.',
    },
    label: t('usersAccess.list.label'),
    noun: t('usersAccess.list.noun'),
    rowId: (u) => u.userId,
    lead: {
      id: 'person',
      label: t('usersAccess.col.person'),
      name: personName,
      cell: (u) => <Who face={face(u)} name={cut(personName(u))} sub={email(u)} />,
    },
    columns: [
      { id: 'schoolRoles', label: t('usersAccess.col.schoolRoles'), cell: (u) => <SchoolRoleChips user={u} t={t} schoolName={schoolName} />, besideHidden: true },
      { id: 'account', label: t('usersAccess.col.account'), cell: (u) => <AccountBadge user={u} t={t} language={language} /> },
      { id: 'lastSeen', label: t('usersAccess.col.lastSeen'), cell: (u) => <PresenceLabelCell user={u} presence={presenceMap?.get(u.userId)} t={t} language={language} wrap />, besideHidden: true },
    ],
    phone: {
      face,
      title: personName,
      // Two accounts can carry one name; the email tells those rows apart, and may break after the @.
      sub: (u) => [t(`usersAccess.account.${u.accountStatus}`), namesakes?.has(personName(u)) ? u.email?.replace('@', '@\u200B') : undefined].filter(Boolean).join(' · '),
      value: lastSeen,
    },
    card: {
      who: (u) => <Who face={face(u)} name={personName(u)} sub={email(u)} />,
      foot: (u) => (
        <>
          <AccountBadge user={u} t={t} language={language} />
          {lastSeen(u)}
        </>
      ),
    },
    search: { placeholder: t('usersAccess.toolbar.search'), label: t('usersAccess.toolbar.searchLabel'), maxLength: USER_SEARCH_MAX_LENGTH },
    presets: {
      key: 'account',
      all,
      choices: ACCOUNT_STATUSES.map((s) => ({ value: s, label: t(`usersAccess.account.${s}`) })),
    },
    filters: [
      { key: 'role', label: t('usersAccess.toolbar.role'), all, choices: GLOBAL_ROLES.map((r) => ({ value: r, label: t(`usersAccess.globalRole.${r}`) })) },
      { key: 'school', label: t('usersAccess.toolbar.school'), all, choices: schools.map((s) => ({ value: s.id, label: s.name })) },
      ...(schoolRoleOn
        ? [{ key: 'schoolRole', label: t('usersAccess.toolbar.schoolRole'), all, choices: abacSchoolRoleSchema.options.map((r) => ({ value: r, label: t(`usersAccess.schoolRole.${r}`) })) }]
        : []),
    ],
    bulk,
    action: { id: 'invite', label: t('usersAccess.col.actions'), cell: (u) => (inviteActionOf(u.accountStatus) ? invite(u) : null) },
    rowTap: 'quick',
    quickLook: ['Account and its note', 'Global role and school roles, with Change', 'Invites sent, with Resend', 'Devices', 'History', 'Disable, Enable or Cancel invitation'],
  }
}

/** The row's invite: Resend, or New invite once it lapsed, in plain tint words (no outline). */
export function InviteButton({ user, sending, t, onInvite }: { user: UserListItem; sending: boolean; t: Translate; onInvite: (user: UserListItem) => void }) {
  const kind = inviteActionOf(user.accountStatus)
  if (!kind) return null
  return (
    <Button variant="ghost" size="sm" isLoading={sending} onClick={() => onInvite(user)} className="text-tint-ink hover:text-tint-ink">
      {t(`usersAccess.actions.${kind}`)}
    </Button>
  )
}
