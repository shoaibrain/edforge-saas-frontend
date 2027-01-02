/**
 * The drawer's Access block: the global role with Change, each school's roles
 * ("Teacher" / "Hillside School · since 1 Kartik 2083") with Change and End…,
 * and + Add a school role. School roles come from `GET /users/:id/roles`,
 * one row per school; Details opens the role at that school, Change swaps the
 * school's most senior role and End ends every role there.
 */

import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import type { RoleAssignmentResponseDto } from '@aibrains/shared-types'
import { isCode } from '@edforge/api-client/errors'
import { formatSchoolDate } from '@edforge/date-utils'
import { Button, QuickLookBlock, Skeleton, SkeletonStatus } from '@edforge/ui'
import { useUserRoles } from '@/hooks/useUsers'
import type { SchoolNameOf, Translate } from '@/lib/users-access'
import type { UserResponseDto } from '@/services/users.service'
import { AddSchoolRoleDialog, ChangeSchoolRoleDialog, EndSchoolRoleDialog } from './SchoolRoleDialogs'
import { ChangeRoleModal } from './UserAccountDialogs'
import { SchoolRoleDetailDialog } from './SchoolRoleDetailDialog'

/**
 * A school's roles that all come from the person's staff record: the record
 * owns them, so they change in People › Staff, not here.
 */
function staffRecordOf(a: RoleAssignmentResponseDto): { sourceId?: string } | null {
  const grants = a.grants ?? []
  if (grants.length === 0 || !grants.every((g) => g.source === 'staff')) return null
  return { sourceId: grants.find((g) => g.sourceId)?.sourceId }
}

type Dialog = { kind: 'add' } | { kind: 'change' | 'end' | 'detail'; assignment: RoleAssignmentResponseDto } | { kind: 'global' }

const QUIET = 'text-sm text-[rgb(var(--text-secondary))]'

export function PersonAccess({
  person,
  name,
  isSelf,
  isLastAdmin = false,
  disabled,
  schools,
  schoolName,
  t,
  language,
}: {
  person: UserResponseDto
  name: string
  isSelf: boolean
  /** The last active organization admin: their global role stays as it is. */
  isLastAdmin?: boolean
  /** A disabled account's global role can be lowered, never raised. */
  disabled: boolean
  schools: readonly { id: string; name: string }[]
  schoolName: SchoolNameOf
  t: Translate
  language: string
}) {
  const roles = useUserRoles(person.userId)
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const close = () => setDialog(null)
  const assignments = roles.data?.schoolRoles ?? []

  let schoolRoles
  if (roles.isPending) {
    schoolRoles = (
      <SkeletonStatus>
        <Skeleton className="h-10 rounded-lg" />
      </SkeletonStatus>
    )
  } else if (roles.isError) {
    schoolRoles = isCode(roles.error, 'ROLE_READ_FORBIDDEN') ? (
      <p className={QUIET}>{t('usersAccess.drawer.refusal.roleReadForbidden')}</p>
    ) : (
      <p className={QUIET}>
        {t('usersAccess.drawer.roles.loadFailed')}{' '}
        <Button variant="link" size="sm" className="h-auto px-0" onClick={() => void roles.refetch()}>{t('usersAccess.error.retry')}</Button>
      </p>
    )
  } else if (assignments.length === 0) {
    schoolRoles = (
      <p className={QUIET}>{person.globalRole === 'TenantAdmin' ? t('usersAccess.drawer.roles.everySchool') : t('usersAccess.drawer.roles.none')}</p>
    )
  } else {
    schoolRoles = (
      <ul className="flex flex-col gap-3">
        {assignments.map((a) => {
          const school = schoolName(a.schoolId) ?? t('usersAccess.chip.otherSchool')
          const since = formatSchoolDate(a.assignedAt, 'medium', { language })
          return (
            <li key={a.schoolId} className="flex items-center justify-between gap-3">
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="text-sm font-medium text-[rgb(var(--text-primary))]">{(a.roles ?? [a.role]).map((r) => t(`usersAccess.schoolRole.${r}`)).join(', ')}</span>
                <span className="text-xs text-[rgb(var(--text-secondary))]">{t('usersAccess.drawer.roles.where', { school, date: since })}</span>
              </span>
              <span className="flex flex-none gap-1.5">
                <Button variant="ghost" size="sm" onClick={() => setDialog({ kind: 'detail', assignment: a })} aria-label={t('usersAccess.drawer.roles.detailsAt', { school })}>
                  {t('usersAccess.drawer.roles.details')}
                </Button>
                {staffRecordOf(a) ? (
                  <Link
                    to="/people/$"
                    params={{ _splat: staffRecordOf(a)!.sourceId ? `staff/${staffRecordOf(a)!.sourceId}` : 'staff' }}
                    className="inline-flex h-8 items-center text-sm font-semibold text-[rgb(var(--tint-ink))]"
                    aria-label={t('usersAccess.drawer.roles.inStaffRecordAt', { school })}
                  >
                    {t('usersAccess.drawer.roles.inStaffRecord')}
                  </Link>
                ) : (
                <>
                <Button variant="outline" size="sm" onClick={() => setDialog({ kind: 'change', assignment: a })} aria-label={t('usersAccess.drawer.roles.changeAt', { school })}>
                  {t('usersAccess.drawer.change')}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="text-[rgb(var(--state-danger-fg))]"
                  onClick={() => setDialog({ kind: 'end', assignment: a })}
                  aria-label={t('usersAccess.drawer.roles.endAt', { school })}
                >
                  {t('usersAccess.drawer.roles.end')}
                </Button>
                </>
                )}
              </span>
            </li>
          )
        })}
      </ul>
    )
  }

  return (
    <QuickLookBlock title={t('usersAccess.drawer.access')}>
      <div className="flex flex-col gap-3 rounded-xl border border-[rgb(var(--border-primary)/0.3)] p-3.5">
        <div className="flex items-center justify-between gap-3">
          <span className="flex flex-col gap-0.5">
            <span className="text-xs text-[rgb(var(--text-secondary))]">{t('usersAccess.col.globalRole')}</span>
            <span className="text-sm font-medium text-[rgb(var(--text-primary))]">{t(`usersAccess.globalRole.${person.globalRole}`)}</span>
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={isSelf || isLastAdmin || (disabled && person.globalRole !== 'TenantAdmin')}
            onClick={() => setDialog({ kind: 'global' })}
            aria-label={t('usersAccess.drawer.changeGlobalRole')}
          >
            {t('usersAccess.drawer.change')}
          </Button>
        </div>

        <div className="h-px bg-[rgb(var(--border-secondary))]" />
        <span className="text-xs text-[rgb(var(--text-secondary))]">{t('usersAccess.col.schoolRoles')}</span>
        {schoolRoles}
        {!roles.isError && (
          <Button variant="link" size="sm" className="h-auto self-start px-0" onClick={() => setDialog({ kind: 'add' })} disabled={roles.isPending}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {t('usersAccess.drawer.roles.add')}
          </Button>
        )}
      </div>

      {dialog?.kind === 'global' && <ChangeRoleModal user={person} t={t} onClose={close} />}
      {dialog?.kind === 'add' && <AddSchoolRoleDialog person={person} name={name} held={assignments} schools={schools} t={t} onClose={close} />}
      {dialog?.kind === 'change' && <ChangeSchoolRoleDialog person={person} name={name} assignment={dialog.assignment} schoolName={schoolName} t={t} onClose={close} />}
      {dialog?.kind === 'detail' && (
        <SchoolRoleDetailDialog person={person} schoolId={dialog.assignment.schoolId} schoolName={schoolName} t={t} language={language} onClose={close} />
      )}
      {dialog?.kind === 'end' && <EndSchoolRoleDialog person={person} name={name} assignment={dialog.assignment} schoolName={schoolName} t={t} onClose={close} />}
    </QuickLookBlock>
  )
}
