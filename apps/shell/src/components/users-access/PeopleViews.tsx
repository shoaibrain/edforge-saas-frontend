/** The Users & Access people, as a list (the default) or as cards, from the same rows. */

import type { ReactNode } from 'react'
import { Checkbox, cn } from '@edforge/ui'
import { personName, type SchoolNameOf, type Translate } from '@/lib/users-access'
import type { UserListItem } from '@/services/users.service'
import { AccountBadge, LastSignIn, PersonCell, SchoolRoleChips } from './PersonParts'

interface PeopleViewProps {
  users: readonly UserListItem[]
  t: Translate
  language: string
  schoolName: SchoolNameOf
  actions: (user: UserListItem) => ReactNode
}

interface Selection {
  selected: ReadonlySet<string>
  onToggle: (userId: string) => void
  onToggleAll: () => void
}

const TH = 'px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]'

export function PeopleList({ users, t, language, schoolName, actions, selection }: PeopleViewProps & { selection: Selection }) {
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
            <th scope="col" className={TH}>{t('usersAccess.col.globalRole')}</th>
            <th scope="col" className={TH}>{t('usersAccess.col.schoolRoles')}</th>
            <th scope="col" className={TH}>{t('usersAccess.col.account')}</th>
            <th scope="col" className={TH}>{t('usersAccess.col.lastSignIn')}</th>
            <th scope="col" className={TH}><span className="sr-only">{t('usersAccess.col.actions')}</span></th>
          </tr>
        </thead>
        <tbody>
          {users.map((u) => {
            const selected = selection.selected.has(u.userId)
            return (
              <tr key={u.userId} className={cn('border-t border-[rgb(var(--border-secondary))] align-top hover:bg-[rgb(var(--background-primary))]', selected && 'bg-[rgb(var(--crayon-teal-soft)/0.4)]')}>
                <td className="w-10 py-3 pl-4">
                  <Checkbox size="sm" checked={selected} onChange={() => selection.onToggle(u.userId)} aria-label={t('usersAccess.list.select', { name: personName(u) })} />
                </td>
                <td className="max-w-xs px-4 py-3"><PersonCell user={u} /></td>
                <td className="whitespace-nowrap px-4 py-3 text-[rgb(var(--text-primary))]">{t(`usersAccess.globalRole.${u.globalRole}`)}</td>
                <td className="px-4 py-3"><SchoolRoleChips user={u} t={t} schoolName={schoolName} /></td>
                <td className="px-4 py-3"><AccountBadge user={u} t={t} language={language} /></td>
                <td className="px-4 py-3"><LastSignIn at={u.lastLoginAt} t={t} language={language} /></td>
                <td className="whitespace-nowrap px-4 py-3 text-right">{actions(u)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export function PeopleCards({ users, t, language, schoolName, actions }: PeopleViewProps) {
  return (
    <ul role="list" aria-label={t('usersAccess.list.label')} className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
      {users.map((u) => (
        <li key={u.userId} className="flex flex-col gap-3 rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1"><PersonCell user={u} /></div>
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
