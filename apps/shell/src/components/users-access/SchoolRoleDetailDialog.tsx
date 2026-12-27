/**
 * A person's role at one school (`GET /users/:id/roles/:schoolId`): where
 * each role comes from, and the details `PATCH` edits there: department,
 * the day access ends and permission exceptions. Changing or ending the
 * role itself stays with Change and End.
 */

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import type { PermissionOverrideDto, RoleAssignmentResponseDto, UpdateRoleDto } from '@aibrains/shared-types'
import { isCode, isRefusal } from '@edforge/api-client/errors'
import { useIsTenantAdmin } from '@edforge/abac'
import { formatSchoolDate } from '@edforge/date-utils'
import { Button, DateInput, IconButton, InlineAlert, Modal, ModalFooter, NativeSelect, Skeleton, SkeletonStatus } from '@edforge/ui'
import { useRoleMatrix, useSchoolRole, useUpdateSchoolRole } from '@/hooks/useUsers'
import { useAuthStore } from '@/stores/auth.store'
import { useSettings, useTenant } from '@/lib/shell-context'
import { endOfDay, lastDayOf } from '@/lib/role-end'
import { catalogFor, humanize } from '@/lib/role-matrix'
import type { SchoolNameOf, Translate } from '@/lib/users-access'
import { tenantService } from '@/services/tenant.service'
import { getSchoolRole, type UserResponseDto } from '@/services/users.service'
import { SaveConflictSheet } from '@/components/settings/SaveConflictSheet'
import { sameValue, saveOverLatest } from '@/lib/settings/save-over-latest'
import { useAccessRefusal } from './useAccountWrites'

type Person = Pick<UserResponseDto, 'userId' | 'firstName' | 'lastName' | 'email'>

const QUIET = 'text-sm text-[rgb(var(--text-secondary))]'

/** The actions an exception can name (`permissionActionSchema`); others in the catalog can't be overridden. */
const OVERRIDE_ACTIONS: readonly string[] = ['view', 'create', 'edit', 'delete', 'manage', 'approve', 'send', 'export']
const isOverrideAction = (a: string): a is PermissionOverrideDto['action'] => OVERRIDE_ACTIONS.includes(a)

interface Grant<R> {
  role: R
  source: string | null
  since: string
}

/** One row per role: a role granted twice (by an admin and from the staff record) lists both sources. */
function groupGrants<R>(grants: Grant<R>[]): { role: R; sources: Omit<Grant<R>, 'role'>[] }[] {
  const rows = new Map<R, Omit<Grant<R>, 'role'>[]>()
  for (const { role, ...source } of grants) rows.set(role, [...(rows.get(role) ?? []), source])
  return [...rows].map(([role, sources]) => ({ role, sources }))
}

type Editable = { departmentId: string; expiresAt: string; permissionOverrides: PermissionOverrideDto[] }

const sorted = (list: readonly PermissionOverrideDto[]) =>
  [...list].sort((a, b) => `${a.resource}:${a.action}`.localeCompare(`${b.resource}:${b.action}`))

/** The values this dialog can change, as it shows them. */
const editable = (role: RoleAssignmentResponseDto, timeZone: string | undefined): Editable => ({
  departmentId: role.departmentId ?? '',
  expiresAt: lastDayOf(role.expiresAt, timeZone),
  permissionOverrides: sorted(role.permissionOverrides ?? []),
})

const pickKeys = (from: Editable, keys: readonly (keyof Editable)[]) =>
  Object.fromEntries(keys.map((key) => [key, from[key]])) as Partial<Editable>

export function SchoolRoleDetailDialog({
  person,
  schoolId,
  schoolName,
  t,
  language,
  onClose,
}: {
  person: Person
  schoolId: string
  schoolName: SchoolNameOf
  t: Translate
  language: string
  onClose: () => void
}) {
  const role = useSchoolRole(person.userId, schoolId)
  const school = schoolName(schoolId) ?? t('usersAccess.chip.otherSchool')

  let body
  if (role.isPending) {
    body = (
      <SkeletonStatus>
        <Skeleton className="h-24 rounded-lg" />
      </SkeletonStatus>
    )
  } else if (role.isError) {
    body = (
      <>
        <p className={QUIET}>
          {isCode(role.error, 'ROLE_READ_FORBIDDEN') ? t('usersAccess.drawer.refusal.roleReadForbidden') : t('usersAccess.drawer.roles.loadFailed')}
        </p>
        <ModalFooter>
          <Button variant="outline" onClick={onClose}>{t('usersAccess.dialog.cancel')}</Button>
        </ModalFooter>
      </>
    )
  } else {
    body = <RoleDetailForm person={person} assignment={role.data} t={t} language={language} onClose={onClose} />
  }

  return (
    <Modal presentation="auto" open onClose={onClose} title={t('usersAccess.drawer.roleDetail.title', { school })} size="lg">
      {body}
    </Modal>
  )
}

function RoleDetailForm({
  person,
  assignment,
  t,
  language,
  onClose,
}: {
  person: Person
  assignment: RoleAssignmentResponseDto
  t: Translate
  language: string
  onClose: () => void
}) {
  const isAdmin = useIsTenantAdmin()
  const settings = useSettings()
  const calendarSystem = settings?.calendarSystem ?? 'gregorian'
  const mutation = useUpdateSchoolRole()
  const { fail, alert, clear } = useAccessRefusal({ person, t, onReloaded: onClose, goneKey: 'usersAccess.drawer.refusal.roleGone' })
  const [refused, setRefused] = useState(false)
  const departments = useQuery({
    queryKey: ['departments', assignment.schoolId],
    queryFn: () => tenantService.getDepartments(assignment.schoolId),
    staleTime: 5 * 60 * 1000,
  })

  // As it was when the dialog opened; `assignment` follows later reads.
  const [base, setBase] = useState(() => editable(assignment, settings?.timezone))
  const [departmentId, setDepartmentId] = useState(base.departmentId)
  const [endsOn, setEndsOn] = useState(base.expiresAt)
  const [overrides, setOverrides] = useState<PermissionOverrideDto[]>(base.permissionOverrides)
  const [conflict, setConflict] = useState<{ saved: Editable; changed: (keyof Editable)[] } | null>(null)
  const [saving, setSaving] = useState(false)

  const mine: Editable = { departmentId, expiresAt: endsOn || base.expiresAt, permissionOverrides: sorted(overrides) }
  const changedKeys = (Object.keys(mine) as (keyof Editable)[]).filter((key) => !sameValue(mine[key], base[key]))
  const dirty = changedKeys.length > 0

  const grants = groupGrants(
    assignment.grants?.length
      ? assignment.grants.map((g) => ({ role: g.role, source: g.source, since: g.grantedAt }))
      : (assignment.roles ?? [assignment.role]).map((r) => ({ role: r, source: null, since: assignment.assignedAt })),
  )

  const save = async (from: Editable, to: Editable) => {
    clear()
    setRefused(false)
    setSaving(true)
    const keys = (Object.keys(to) as (keyof Editable)[]).filter((key) => !sameValue(to[key], from[key]))
    const data: UpdateRoleDto = {}
    if (keys.includes('departmentId')) data.departmentId = to.departmentId
    if (keys.includes('expiresAt')) data.expiresAt = endOfDay(to.expiresAt)
    if (keys.includes('permissionOverrides')) data.permissionOverrides = to.permissionOverrides
    try {
      const outcome = await saveOverLatest({
        base: pickKeys(from, keys),
        mine: pickKeys(to, keys),
        read: () => getSchoolRole(person.userId, assignment.schoolId),
        pick: (role) => editable(role, settings?.timezone),
        write: (version) =>
          mutation.mutateAsync({ userId: person.userId, schoolId: assignment.schoolId, data: { ...data, ...(version !== undefined && { expectedVersion: version }) } as UpdateRoleDto }),
      })
      if (!outcome.saved) {
        setConflict({ saved: editable(outcome.latest, settings?.timezone), changed: outcome.changed })
        return
      }
      toast.success(t('usersAccess.drawer.roleDetail.saved'))
      onClose()
    } catch (err) {
      // A plain 403 (no code) is the server's "only a tenant admin or the school's principal" rule.
      if (isRefusal(err) && !isCode(err, 'DELEGATION_DENIED')) setRefused(true)
      else fail(err)
    } finally {
      setSaving(false)
    }
  }

  // Takes the saved values for every field this person has not changed.
  const rebased = (saved: Editable, keepChanged: boolean): Editable => {
    const next = { ...saved }
    for (const key of changedKeys) {
      if (keepChanged || !conflict?.changed.includes(key)) Object.assign(next, { [key]: mine[key] })
    }
    return next
  }
  const resolve = (keepMine: boolean) => {
    if (!conflict) return
    const next = rebased(conflict.saved, keepMine)
    setBase(conflict.saved)
    setDepartmentId(next.departmentId)
    setEndsOn(next.expiresAt)
    setOverrides(next.permissionOverrides)
    setConflict(null)
    if (keepMine) void save(conflict.saved, next)
  }

  const shown = (key: keyof Editable, value: Editable) => {
    if (key === 'departmentId') return departments.data?.find((d) => d.id === value.departmentId)?.name ?? ''
    if (key === 'expiresAt') return value.expiresAt ? formatSchoolDate(value.expiresAt, 'medium', { language }) : ''
    return value.permissionOverrides
      .map((o) => t(`usersAccess.drawer.roleDetail.${o.effect}`, { resource: t(`rbac.resources.${o.resource}`, { defaultValue: humanize(o.resource) }), action: t(`rbac.actions.${o.action}`, { defaultValue: humanize(o.action) }) }))
      .join(', ')
  }
  const fieldLabel: Record<keyof Editable, string> = {
    departmentId: t('usersAccess.drawer.roleDetail.department'),
    expiresAt: t('usersAccess.drawer.roleDetail.endsOn'),
    permissionOverrides: t('usersAccess.drawer.roleDetail.exceptions'),
  }

  return (
    <>
      <div className="flex flex-col gap-5">
        <section className="flex flex-col gap-2">
          <h3 className="text-xs font-semibold text-[rgb(var(--text-secondary))]">{t('usersAccess.drawer.roleDetail.roles')}</h3>
          <ul className="flex flex-col gap-1.5">
            {grants.map((g) => (
              <li key={g.role} className="flex items-baseline justify-between gap-3 text-sm">
                <span className="font-medium text-[rgb(var(--text-primary))]">{t(`usersAccess.schoolRole.${g.role}`)}</span>
                <span className="flex flex-col items-end text-xs text-[rgb(var(--text-secondary))]">
                  {g.sources.map((src) => (
                    <span key={src.source ?? 'role'}>
                      {src.source ? `${t(`usersAccess.drawer.roleDetail.source.${src.source}`)} · ` : ''}
                      {t('usersAccess.drawer.roleDetail.since', { date: formatSchoolDate(src.since, 'medium', { language }) })}
                    </span>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <div className="grid grid-cols-2 gap-3">
          <NativeSelect
            label={t('usersAccess.drawer.roleDetail.department')}
            optionalText={null}
            value={departmentId}
            onChange={(v) => setDepartmentId(v ?? '')}
            clearable
            placeholder={t('usersAccess.drawer.roleDetail.noDepartment')}
            options={(departments.data ?? []).filter((d) => d.isActive !== false).map((d) => ({ value: d.id, label: d.name }))}
          />
          <DateInput
            label={t('usersAccess.drawer.roleDetail.endsOn')}
            value={endsOn}
            onChange={setEndsOn}
            calendarSystem={calendarSystem}
            placeholder={t('usersAccess.drawer.roleDetail.noEnd')}
            className="w-full"
          />
        </div>

        <PermissionExceptions overrides={overrides} onChange={setOverrides} editable={isAdmin} t={t} />

        {refused && <InlineAlert variant="warning">{t('usersAccess.drawer.roleDetail.refused')}</InlineAlert>}
        {alert}
        {conflict && (
          <SaveConflictSheet
            rows={conflict.changed.map((key) => ({ label: fieldLabel[key], latest: shown(key, conflict.saved), mine: shown(key, mine) }))}
            busy={saving}
            onClose={() => setConflict(null)}
            onSaveMine={() => resolve(true)}
            onUseLatest={() => resolve(false)}
          />
        )}
      </div>
      <ModalFooter>
        <Button variant="outline" onClick={onClose}>{t('usersAccess.dialog.cancel')}</Button>
        <Button onClick={() => void save(base, mine)} disabled={!dirty || !!conflict} isLoading={saving}>{t('usersAccess.drawer.roleDetail.save')}</Button>
      </ModalFooter>
    </>
  )
}

function PermissionExceptions({
  overrides,
  onChange,
  editable,
  t,
}: {
  overrides: PermissionOverrideDto[]
  onChange: (next: PermissionOverrideDto[]) => void
  editable: boolean
  t: Translate
}) {
  const user = useAuthStore((s) => s.user)
  const { archetype } = useTenant()
  const { catalog } = useRoleMatrix(editable ? user?.id : undefined)
  const permissions = catalogFor(catalog.data?.permissions ?? [], archetype)
  const [resource, setResource] = useState<string | null>(null)
  const [action, setAction] = useState<string | null>(null)
  const [effect, setEffect] = useState<'allow' | 'deny'>('allow')
  const actions = (permissions.find((p) => p.resource === resource)?.actions ?? []).filter(isOverrideAction)
  const resourceName = (r: string) => t(`rbac.resources.${r}`, { defaultValue: humanize(r) })
  const actionName = (a: string) => t(`rbac.actions.${a}`, { defaultValue: humanize(a) })
  const taken = overrides.some((o) => o.resource === resource && o.action === action)

  const add = () => {
    if (!resource || !action || taken) return
    if (!isOverrideAction(action)) return
    onChange([...overrides, { resource, action, effect }])
    setAction(null)
  }

  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-xs font-semibold text-[rgb(var(--text-secondary))]">{t('usersAccess.drawer.roleDetail.exceptions')}</h3>
      {overrides.length === 0 ? (
        <p className={QUIET}>{t('usersAccess.drawer.roleDetail.noExceptions')}</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {overrides.map((o) => {
            const label = t(`usersAccess.drawer.roleDetail.${o.effect}`, { resource: resourceName(o.resource), action: actionName(o.action) })
            return (
              <li key={`${o.resource}:${o.action}`} className="flex items-center justify-between gap-3 text-sm text-[rgb(var(--text-primary))]">
                <span>{label}</span>
                {editable && (
                  <IconButton
                    icon={Trash2}
                    signature="remove"
                    iconSize={12}
                    className="h-6 w-6"
                    label={t('usersAccess.drawer.roleDetail.removeException', { exception: label })}
                    onClick={() => onChange(overrides.filter((x) => x !== o))}
                  />
                )}
              </li>
            )
          })}
        </ul>
      )}
      {editable ? (
        <div className="flex flex-wrap items-end gap-2">
          <NativeSelect
            className="min-w-40 flex-1"
            label={t('usersAccess.drawer.roleDetail.resource')}
            optionalText={null}
            value={resource}
            onChange={(v) => {
              setResource(v)
              setAction(null)
            }}
            placeholder={t('usersAccess.drawer.roleDetail.pickResource')}
            options={permissions.map((p) => ({ value: p.resource, label: resourceName(p.resource) }))}
          />
          <NativeSelect
            className="min-w-32 flex-1"
            label={t('usersAccess.drawer.roleDetail.action')}
            optionalText={null}
            value={action}
            onChange={setAction}
            disabled={!resource}
            placeholder={t('usersAccess.drawer.roleDetail.pickAction')}
            options={actions.map((a) => ({ value: a, label: actionName(a) }))}
          />
          <NativeSelect
            aria-label={t('usersAccess.drawer.roleDetail.effect')}
            value={effect}
            onChange={(v) => setEffect((v as 'allow' | 'deny' | null) ?? 'allow')}
            options={[
              { value: 'allow', label: t('usersAccess.drawer.roleDetail.effectAllow') },
              { value: 'deny', label: t('usersAccess.drawer.roleDetail.effectDeny') },
            ]}
          />
          <Button variant="outline" onClick={add} disabled={!resource || !action || taken}>{t('usersAccess.drawer.roleDetail.addException')}</Button>
        </div>
      ) : (
        <p className="text-xs text-[rgb(var(--text-tertiary))]">{t('usersAccess.drawer.roleDetail.exceptionsAdminOnly')}</p>
      )}
    </section>
  )
}
