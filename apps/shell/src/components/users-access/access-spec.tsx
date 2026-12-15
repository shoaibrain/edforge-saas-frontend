/**
 * Users & access as a ListSpec (#790 S8-09, P-4 settings-access board):
 * Person, School roles, Account, Last sign-in and the row's actions. The
 * board's tablet drops School roles (priority 3); the person's drawer drops
 * School roles and Last sign-in (priority 2). The global role sits in its own
 * column only from 2xl, and under the name below that.
 */
import type { ReactNode } from 'react'
import { cn, type FieldSpec, type ListSpec } from '@edforge/ui'
import { personName, type SchoolNameOf, type Translate } from '@/lib/users-access'
import type { UserListItem } from '@/services/users.service'
import { AccountBadge, PersonCell, PresenceLabelCell, SchoolRoleChips } from './PersonParts'
import type { PresenceSummaryItem } from '@/hooks/useUsers'

export interface AccessSpecContext {
  t: Translate
  language: string
  schoolName: SchoolNameOf
  actions: (user: UserListItem) => ReactNode
  openId?: string
  onOpen: (user: UserListItem) => void
  presenceMap?: ReadonlyMap<string, PresenceSummaryItem>
  isAdmin?: boolean
}

export function accessListSpec({ t, language, schoolName, actions, openId, onOpen, presenceMap, isAdmin = true }: AccessSpecContext): ListSpec<UserListItem> {
  const fields: FieldSpec<UserListItem>[] = [
    {
      id: 'person',
      label: t('usersAccess.col.person'),
      value: (u) => (
        <div className="max-w-60">
          <PersonCell user={u} open={openId === u.userId} onOpen={onOpen} />
          {(isAdmin || u.globalRole === 'TenantAdmin') && (
            <span className={cn('mt-1 block truncate pl-11 text-xs text-[rgb(var(--text-tertiary))]', !openId && '2xl:hidden')}>
              {t(`usersAccess.globalRole.${u.globalRole}`)}
            </span>
          )}
        </div>
      ),
      text: personName,
      card: 'title',
      priority: 1,
    },
    ...(isAdmin
      ? [
          {
            id: 'globalRole',
            label: t('usersAccess.col.globalRole'),
            value: (u: UserListItem) => t(`usersAccess.globalRole.${u.globalRole}`),
            card: 'none' as const,
            priority: 2 as const,
            column: { className: 'hidden 2xl:table-cell whitespace-nowrap text-[rgb(var(--text-primary))]' },
          },
        ]
      : []),
    { id: 'schoolRoles', label: t('usersAccess.col.schoolRoles'), value: (u) => <SchoolRoleChips user={u} t={t} schoolName={schoolName} />, card: 'none', priority: 3 },
    { id: 'account', label: t('usersAccess.col.account'), value: (u) => <AccountBadge user={u} t={t} language={language} />, text: (u) => u.accountStatus, card: 'trailing', priority: 1 },
    {
      id: 'lastSeen',
      label: t('usersAccess.col.lastSeen'),
      value: (u) => <PresenceLabelCell user={u} presence={presenceMap?.get(u.userId)} t={t} language={language} />,
      text: (u) => u.lastSeenAt ?? u.lastLoginAt ?? '',
      card: 'meta',
      priority: 2,
    },
    { id: 'actions', label: t('usersAccess.col.actions'), value: actions, card: 'none', priority: 1, column: { align: 'end', className: 'whitespace-nowrap' } },
  ]
  return {
    id: 'settings.access',
    fields,
    rowId: (u) => u.userId,
    rowHref: (u) => `/settings/organization/access?person=${encodeURIComponent(u.userId)}`,
    search: { server: true },
    quickLook: { width: 384 },
    empty: { title: t('usersAccess.empty.none') },
  }
}
