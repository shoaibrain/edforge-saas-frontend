/**
 * The Users & Access people, as a list (the default) or as cards, from the
 * same rows. A row or card opens the person's drawer; while it is open the
 * list drops its middle columns below 2xl and the cards go to two across.
 * Below 2xl the global role moves under the person's name either way, so the
 * row actions stay in view next to the Settings sidebar.
 */

import type { ReactNode } from 'react'
import { Checkbox, cn } from '@edforge/ui'
import { openUnlessControl, personName, type SchoolNameOf, type Translate } from '@/lib/users-access'
import type { UserListItem } from '@/services/users.service'
import { AccountBadge, LastSignIn, PersonCell, SchoolRoleChips } from './PersonParts'

interface PeopleViewProps {
  users: readonly UserListItem[]
  t: Translate
  language: string
  schoolName: SchoolNameOf
  actions: (user: UserListItem) => ReactNode
  /** The person whose drawer is open. */
  openId?: string
  onOpen: (user: UserListItem) => void
}

interface Selection {
  selected: ReadonlySet<string>
  onToggle: (userId: string) => void
  onToggleAll: () => void
}

const TH = 'px-3 py-3 text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]'

export function PeopleList({ users, t, language, schoolName, actions, openId, onOpen, selection }: PeopleViewProps & { selection: Selection }) {
  const wide = 'hidden 2xl:table-cell'
  const side = openId ? wide : ''
  const allSelected = users.length > 0 && users.every((u) => selection.selected.has(u.userId))
  const someSelected = !allSelected && users.some((u) => selection.selected.has(u.userId))
  return (
    <div className="overflow-x-auto rounded-xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))]">
      <table className="w-full border-collapse text-sm" aria-label={t('usersAccess.list.label')}>
        <thead>
          <tr className="bg-[rgb(var(--background-primary))] text-left">
            <th scope="col" className="w-10 py-3 pl-4">
              <Checkbox size="sm" checked={allSelected} indeterminate={someSelected} onChange={selection.onToggleAll} aria-label={t('usersAccess.list.selectAll')} />
            </th>
            <th scope="col" className={TH}>{t('usersAccess.col.person')}</th>
            <th scope="col" className={cn(TH, wide)}>{t('usersAccess.col.globalRole')}</th>
            <th scope="col" className={cn(TH, side)}>{t('usersAccess.col.schoolRoles')}</th>
            <th scope="col" className={TH}>{t('usersAccess.col.account')}</th>
            <th scope="col" className={cn(TH, side)}>{t('usersAccess.col.lastSignIn')}</th>
            <th scope="col" className={TH}><span className="sr-only">{t('usersAccess.col.actions')}</span></th>
          </tr>
        </thead>
        <tbody>
          {users.map((u) => {
            const selected = selection.selected.has(u.userId)
            const open = openId === u.userId
            return (
              <tr
                key={u.userId}
                onClick={(e) => openUnlessControl(e, () => onOpen(u))}
                className={cn('cursor-pointer border-t border-[rgb(var(--border-secondary))] align-top hover:bg-[rgb(var(--background-primary))]', (selected || open) && 'bg-[rgb(var(--crayon-teal-soft)/0.4)]')}
              >
                <td className="w-10 py-3 pl-4">
                  <Checkbox size="sm" checked={selected} onChange={() => selection.onToggle(u.userId)} aria-label={t('usersAccess.list.select', { name: personName(u) })} />
                </td>
                <td className="px-3 py-3">
                  <div className="max-w-60">
                    <PersonCell user={u} open={open} onOpen={onOpen} />
                    <span className="mt-1 block truncate pl-11 text-xs text-[rgb(var(--text-tertiary))] 2xl:hidden">{t(`usersAccess.globalRole.${u.globalRole}`)}</span>
                  </div>
                </td>
                <td className={cn('whitespace-nowrap px-3 py-3 text-[rgb(var(--text-primary))]', wide)}>{t(`usersAccess.globalRole.${u.globalRole}`)}</td>
                <td className={cn('px-3 py-3', side)}><SchoolRoleChips user={u} t={t} schoolName={schoolName} /></td>
                <td className="px-3 py-3"><AccountBadge user={u} t={t} language={language} /></td>
                <td className={cn('px-3 py-3', side)}><LastSignIn at={u.lastLoginAt} t={t} language={language} /></td>
                <td className="whitespace-nowrap px-3 py-3 text-right">{actions(u)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export function PeopleCards({ users, t, language, schoolName, actions, openId, onOpen }: PeopleViewProps) {
  return (
    <ul role="list" aria-label={t('usersAccess.list.label')} className={cn('grid grid-cols-1 gap-3.5 sm:grid-cols-2', !openId && 'xl:grid-cols-3')}>
      {users.map((u) => (
        <li
          key={u.userId}
          onClick={(e) => openUnlessControl(e, () => onOpen(u))}
          className={cn(
            'flex cursor-pointer flex-col gap-3 rounded-2xl border bg-[rgb(var(--background-secondary))] p-4',
            openId === u.userId ? 'border-[rgb(var(--crayon-teal))]' : 'border-[rgb(var(--border-primary)/0.3)]',
          )}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1"><PersonCell user={u} open={openId === u.userId} onOpen={onOpen} /></div>
            {actions(u)}
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">{t(`usersAccess.globalRole.${u.globalRole}`)}</span>
            <SchoolRoleChips user={u} t={t} schoolName={schoolName} />
          </div>
          <div className="mt-auto flex items-start justify-between gap-3 border-t border-[rgb(var(--border-secondary))] pt-3 text-sm">
            <AccountBadge user={u} t={t} language={language} />
            <span className="flex flex-col items-end gap-0.5 text-right">
              <span className="text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">{t('usersAccess.col.lastSignIn')}</span>
              <LastSignIn at={u.lastLoginAt} t={t} language={language} />
            </span>
          </div>
        </li>
      ))}
    </ul>
  )
}
