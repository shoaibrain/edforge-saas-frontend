/**
 * The Users & Access people, as a list (the default) or as cards, from the
 * same rows. The list's columns come from the Users & access ListSpec
 * (`accessListSpec`, S8-09). A row or card opens the person's drawer; while
 * it is open the list drops its priority-2 columns and the cards go to two across.
 * Below 2xl the global role moves under the person's name either way, so the
 * row actions stay in view next to the Settings sidebar.
 */

import type { ReactNode } from 'react'
import { Checkbox, TABLET_HIDDEN, cn, visibleFields, type FieldSpec, type ListSpec } from '@edforge/ui'
import { openUnlessControl, personName, type SchoolNameOf, type Translate } from '@/lib/users-access'
import type { UserListItem } from '@/services/users.service'
import { AccountBadge, PersonCell, PresenceLabelCell, SchoolRoleChips } from './PersonParts'
import type { PresenceSummaryItem } from '@/hooks/useUsers'

interface PeopleViewProps {
  users: readonly UserListItem[]
  t: Translate
  language: string
  schoolName: SchoolNameOf
  actions: (user: UserListItem) => ReactNode
  /** The person whose drawer is open. */
  openId?: string
  onOpen: (user: UserListItem) => void
  presenceMap?: ReadonlyMap<string, PresenceSummaryItem>
  isAdmin?: boolean
}

interface Selection {
  selected: ReadonlySet<string>
  onToggle: (userId: string) => void
  onToggleAll: () => void
}

const TH = 'px-3 py-3 text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]'

export function PeopleList({ spec, users, t, openId, onOpen, selection }: Pick<PeopleViewProps, 'users' | 't' | 'openId' | 'onOpen'> & { spec: ListSpec<UserListItem>; selection: Selection }) {
  const fields = visibleFields(spec.fields, { layout: 'desktop', quickLook: !!openId })
  const allSelected = users.length > 0 && users.every((u) => selection.selected.has(u.userId))
  const someSelected = !allSelected && users.some((u) => selection.selected.has(u.userId))
  const cell = (f: FieldSpec<UserListItem>) => cn(f.priority === 3 && TABLET_HIDDEN, f.column?.align === 'end' && 'text-right', f.column?.className)
  return (
    <div className="overflow-x-auto rounded-xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))]" data-list={spec.id}>
      <table className="w-full border-collapse text-sm" aria-label={t('usersAccess.list.label')}>
        <thead>
          <tr className="bg-[rgb(var(--background-primary))] text-left">
            <th scope="col" className="w-10 py-3 pl-4">
              <Checkbox size="sm" checked={allSelected} indeterminate={someSelected} onChange={selection.onToggleAll} aria-label={t('usersAccess.list.selectAll')} />
            </th>
            {fields.map((f) => (
              <th key={f.id} scope="col" className={cn(TH, cell(f))}>
                {f.id === 'actions' ? <span className="sr-only">{f.label}</span> : f.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {users.map((u) => {
            const selected = selection.selected.has(u.userId)
            const open = openId === u.userId
            return (
              <tr
                key={spec.rowId(u)}
                onClick={(e) => openUnlessControl(e, () => onOpen(u))}
                className={cn('cursor-pointer border-t border-[rgb(var(--border-secondary))] align-top hover:bg-[rgb(var(--background-primary))]', (selected || open) && 'bg-[rgb(var(--tint-soft)/0.4)]')}
              >
                <td className="w-10 py-3 pl-4">
                  <Checkbox size="sm" checked={selected} onChange={() => selection.onToggle(u.userId)} aria-label={t('usersAccess.list.select', { name: personName(u) })} />
                </td>
                {fields.map((f) => (
                  <td key={f.id} className={cn('px-3 py-3', cell(f))}>{f.value(u)}</td>
                ))}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export function PeopleCards({ users, t, language, schoolName, actions, openId, onOpen, presenceMap, isAdmin = true }: PeopleViewProps) {
  return (
    <ul role="list" aria-label={t('usersAccess.list.label')} className={cn('grid grid-cols-1 gap-3.5 sm:grid-cols-2', !openId && 'xl:grid-cols-3')}>
      {users.map((u) => (
        <li
          key={u.userId}
          onClick={(e) => openUnlessControl(e, () => onOpen(u))}
          className={cn(
            'flex cursor-pointer flex-col gap-3 rounded-2xl border bg-[rgb(var(--background-secondary))] p-4',
            openId === u.userId ? 'border-[rgb(var(--tint))]' : 'border-[rgb(var(--border-primary)/0.3)]',
          )}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1"><PersonCell user={u} open={openId === u.userId} onOpen={onOpen} /></div>
            {actions(u)}
          </div>
          <div className="flex flex-col gap-1.5">
            {(isAdmin || u.globalRole === 'TenantAdmin') && (
              <span className="text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">{t(`usersAccess.globalRole.${u.globalRole}`)}</span>
            )}
            <SchoolRoleChips user={u} t={t} schoolName={schoolName} />
          </div>
          <div className="mt-auto flex items-start justify-between gap-3 border-t border-[rgb(var(--border-secondary))] pt-3 text-sm">
            <AccountBadge user={u} t={t} language={language} />
            <span className="flex flex-col items-end gap-0.5 text-right">
              <span className="text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">{t('usersAccess.col.lastSeen')}</span>
              <PresenceLabelCell user={u} presence={presenceMap?.get(u.userId)} t={t} language={language} />
            </span>
          </div>
        </li>
      ))}
    </ul>
  )
}
