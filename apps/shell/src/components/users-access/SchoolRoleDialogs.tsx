/**
 * The drawer's school-role dialogs: add a role at a school, change the
 * school's most senior role, and end every role at a school with a reason.
 * Refusals show in place; a stale read or an already-ended role reloads the
 * person instead.
 */

import { useState } from 'react'
import { toast } from 'sonner'
import type { AbacSchoolRole, RoleAssignmentResponseDto } from '@aibrains/shared-types'
import { Button, Field, Modal, ModalFooter, Select, Textarea } from '@edforge/ui'
import { useAssignSchoolRole, useChangeSchoolRole, useEndSchoolRole } from '@/hooks/useUsers'
import { STAFF_SCHOOL_ROLES } from '@/lib/person-access'
import type { SchoolNameOf, Translate } from '@/lib/users-access'
import type { UserResponseDto } from '@/services/users.service'
import { useAccessRefusal } from './useAccountWrites'

type Person = Pick<UserResponseDto, 'userId' | 'firstName' | 'lastName' | 'email'>

const useRoleRefusal = (person: Person, t: Translate, onClose: () => void) =>
  useAccessRefusal({ person, t, onReloaded: onClose, goneKey: 'usersAccess.drawer.refusal.roleGone' })

const roleOptions = (roles: readonly AbacSchoolRole[], t: Translate) => roles.map((r) => ({ value: r, label: t(`usersAccess.schoolRole.${r}`) }))

export function AddSchoolRoleDialog({
  person,
  name,
  held,
  schools,
  t,
  onClose,
}: {
  person: Person
  name: string
  /** Live roles per school, so a role already held is not offered again. */
  held: readonly RoleAssignmentResponseDto[]
  schools: readonly { id: string; name: string }[]
  t: Translate
  onClose: () => void
}) {
  const [schoolId, setSchoolId] = useState<string | null>(schools.length === 1 ? schools[0].id : null)
  const [role, setRole] = useState<AbacSchoolRole | null>(null)
  const mutation = useAssignSchoolRole()
  const { fail, alert, clear } = useRoleRefusal(person, t, onClose)
  const heldHere = held.find((r) => r.schoolId === schoolId)?.roles ?? []
  const available = STAFF_SCHOOL_ROLES.filter((r) => !heldHere.includes(r))
  const school = schools.find((s) => s.id === schoolId)

  const submit = () => {
    if (!schoolId || !role || !school) return
    clear()
    mutation.mutate(
      { userId: person.userId, schoolId, role },
      {
        onSuccess: () => {
          toast.success(t('usersAccess.drawer.roles.added', { name, role: t(`usersAccess.schoolRole.${role}`), school: school.name }))
          onClose()
        },
        onError: fail,
      },
    )
  }

  return (
    <Modal presentation="auto" open onClose={onClose} title={t('usersAccess.drawer.roles.addTitle')} description={t('usersAccess.drawer.roles.addBody', { name })} size="md">
      <div className="flex flex-col gap-4">
        <Select
          label={t('usersAccess.drawer.roles.school')}
          required
          value={schoolId}
          onChange={(v) => {
            setSchoolId(v)
            setRole(null)
          }}
          placeholder={t('usersAccess.drawer.roles.pickSchool')}
          options={schools.map((s) => ({ value: s.id, label: s.name }))}
        />
        <Select
          label={t('usersAccess.drawer.roles.role')}
          required
          value={role}
          onChange={(v) => setRole(v as AbacSchoolRole | null)}
          placeholder={t('usersAccess.drawer.roles.pickRole')}
          disabled={!schoolId}
          emptyMessage={t('usersAccess.drawer.roles.allHeld')}
          options={roleOptions(available, t)}
        />
        {alert}
      </div>
      <ModalFooter>
        <Button variant="outline" onClick={onClose}>{t('usersAccess.dialog.cancel')}</Button>
        <Button onClick={submit} disabled={!schoolId || !role} isLoading={mutation.isPending}>{t('usersAccess.drawer.roles.addSubmit')}</Button>
      </ModalFooter>
    </Modal>
  )
}

export function ChangeSchoolRoleDialog({
  person,
  name,
  assignment,
  schoolName,
  t,
  onClose,
}: {
  person: Person
  name: string
  assignment: RoleAssignmentResponseDto
  schoolName: SchoolNameOf
  t: Translate
  onClose: () => void
}) {
  const [role, setRole] = useState<AbacSchoolRole | null>(null)
  const mutation = useChangeSchoolRole()
  const { fail, alert, clear } = useRoleRefusal(person, t, onClose)
  const school = schoolName(assignment.schoolId) ?? t('usersAccess.chip.otherSchool')
  const roles = assignment.roles ?? [assignment.role]
  const others = roles.filter((r) => r !== assignment.role)
  const current = t(`usersAccess.schoolRole.${assignment.role}`)

  const submit = () => {
    if (!role) return
    clear()
    mutation.mutate(
      { userId: person.userId, schoolId: assignment.schoolId, newRole: role },
      {
        onSuccess: () => {
          toast.success(t('usersAccess.drawer.roles.changed', { name, role: t(`usersAccess.schoolRole.${role}`), school }))
          onClose()
        },
        onError: fail,
      },
    )
  }

  return (
    <Modal presentation="auto" open onClose={onClose} title={t('usersAccess.drawer.roles.changeTitle', { school })} description={t('usersAccess.drawer.roles.changeBody', { name, role: current })} size="md">
      <div className="flex flex-col gap-4">
        <Select
          label={t('usersAccess.drawer.roles.newRole')}
          required
          value={role}
          onChange={(v) => setRole(v as AbacSchoolRole | null)}
          placeholder={t('usersAccess.drawer.roles.pickRole')}
          emptyMessage={t('usersAccess.drawer.roles.allHeld')}
          options={roleOptions(STAFF_SCHOOL_ROLES.filter((r) => !roles.includes(r)), t)}
        />
        {others.length > 0 && (
          <p className="text-sm text-[rgb(var(--text-secondary))]">
            {t('usersAccess.drawer.roles.othersStay', { roles: others.map((r) => t(`usersAccess.schoolRole.${r}`)).join(', ') })}
          </p>
        )}
        {alert}
      </div>
      <ModalFooter>
        <Button variant="outline" onClick={onClose}>{t('usersAccess.dialog.cancel')}</Button>
        <Button onClick={submit} disabled={!role} isLoading={mutation.isPending}>{t('usersAccess.drawer.roles.changeSubmit')}</Button>
      </ModalFooter>
    </Modal>
  )
}

const REASON_MAX = 500

export function EndSchoolRoleDialog({
  person,
  name,
  assignment,
  schoolName,
  t,
  onClose,
}: {
  person: Person
  name: string
  assignment: RoleAssignmentResponseDto
  schoolName: SchoolNameOf
  t: Translate
  onClose: () => void
}) {
  const [reason, setReason] = useState('')
  const mutation = useEndSchoolRole()
  const { fail, alert, clear } = useRoleRefusal(person, t, onClose)
  const school = schoolName(assignment.schoolId) ?? t('usersAccess.chip.otherSchool')
  const roles = (assignment.roles ?? [assignment.role]).map((r) => t(`usersAccess.schoolRole.${r}`)).join(', ')
  const why = reason.trim()

  const submit = () => {
    if (!why) return
    clear()
    mutation.mutate(
      { userId: person.userId, schoolId: assignment.schoolId, reason: why },
      {
        onSuccess: () => {
          toast.success(t('usersAccess.drawer.roles.ended', { name, school }))
          onClose()
        },
        onError: fail,
      },
    )
  }

  return (
    <Modal presentation="auto" open onClose={onClose} title={t('usersAccess.drawer.roles.endTitle', { roles, school })} description={t('usersAccess.drawer.roles.endBody', { name, school })} size="md">
      <div className="flex flex-col gap-4">
        <Field label={t('usersAccess.drawer.roles.reason')} helperText={t('usersAccess.drawer.roles.reasonHelp')} required>
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2} maxLength={REASON_MAX} />
        </Field>
        {alert}
      </div>
      <ModalFooter>
        <Button variant="outline" onClick={onClose}>{t('usersAccess.dialog.cancel')}</Button>
        <Button variant="danger" onClick={submit} disabled={!why} isLoading={mutation.isPending}>{t('usersAccess.drawer.roles.endSubmit')}</Button>
      </ModalFooter>
    </Modal>
  )
}
