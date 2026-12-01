/**
 * Profile › Access › Roles at this school: every sign-in role the person
 * holds here and where each comes from (their job, or an admin who added
 * it), Add role for an organization admin, and a note when one person is
 * both Principal and Accountant. The note informs; nothing is blocked.
 * Roles belong to the login, so before there is one the card says what the
 * job will give.
 */
import { useState, type ReactNode } from 'react'
import { BookOpen, Building2, Calculator, Crown, HandHeart, HeartPulse, UserRoundCog } from 'lucide-react'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { isCode, readApiError } from '@edforge/api-client/errors'
import { Avatar, InlineAlert, Modal, cn } from '@edforge/ui'
import { avatarUrl } from '@edforge/ui/avatar'
import type { StaffResponseDto } from '@aibrains/shared-types'
import { useAddSchoolRole, useUserRoles } from '../../hooks'
import { addableRoles, heldRoles, leadsAndKeepsAccounts, suggestedSignInRole, type SignInRole } from '../../lib/people'
import { ChoiceChip } from '../people-ui/choices'
import { Callout, HeadLink, PCard } from '../people-ui/kit'
import { Chip } from '../people-ui/parts'
const ROLE_ICON: Record<SignInRole, ReactNode> = {
  Principal: <Crown />,
  VicePrincipal: <UserRoundCog />,
  Teacher: <BookOpen />,
  Accountant: <Calculator />,
  Staff: <Building2 />,
  Counselor: <HandHeart />,
  Nurse: <HeartPulse />,
}

const BTN = 'inline-flex h-10 items-center rounded-xl px-4 text-sm font-semibold disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]'

type RoleStaff = Pick<StaffResponseDto, 'staffId' | 'userId' | 'firstName' | 'lastSurname' | 'role'>

export function SchoolRolesCard({ staff, schoolId, schoolName, canAdd }: {
  staff: RoleStaff
  schoolId: string
  schoolName?: string
  /** An organization admin, for someone who can still be given access. */
  canAdd: boolean
}) {
  const { t } = useTranslation('people')
  const roles = useUserRoles(staff.userId)
  const [adding, setAdding] = useState(false)
  const roleName = (role: string) => t(`lifecycle.schoolRole.${role}`, { defaultValue: role })
  const held = heldRoles(roles.data?.schoolRoles?.find((r) => r.schoolId === schoolId))
  const names = held.map((h) => h.role)
  const canAddNow = canAdd && roles.isSuccess && addableRoles(names).length > 0

  let body: ReactNode
  if (!staff.userId) {
    body = <p className="px-4 py-3 text-sm text-[rgb(var(--text-secondary))]">{t('profile.rolesCard.noLogin', { name: staff.firstName, role: roleName(suggestedSignInRole(staff.role)) })}</p>
  } else if (roles.isPending) {
    body = <div className="m-4 h-10 animate-pulse rounded-lg bg-[rgb(var(--background-tertiary))]" aria-busy="true" />
  } else if (roles.isError) {
    body = (
      <p className="px-4 py-3 text-sm text-[rgb(var(--text-secondary))]">
        {t('profile.rolesCard.loadFailed')} <HeadLink onClick={() => void roles.refetch()}>{t('profile.rolesCard.retry')}</HeadLink>
      </p>
    )
  } else if (held.length === 0) {
    body = <p className="px-4 py-3 text-sm text-[rgb(var(--text-secondary))]">{t('profile.rolesCard.none', { name: staff.firstName })}</p>
  } else {
    body = (
      <>
        <ul className="divide-y divide-[rgb(var(--border-secondary))]">
          {held.map((h) => (
            <li key={h.role} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-3">
              <Chip tone="neutral">{roleName(h.role)}</Chip>
              <span className="text-xs text-[rgb(var(--text-secondary))]">{h.sources.map((s) => t(`profile.rolesCard.source.${s}`)).join(' · ')}</span>
            </li>
          ))}
        </ul>
        {leadsAndKeepsAccounts(names) && (
          <div className="border-t border-[rgb(var(--border-secondary))] p-4">
            <Callout tone="neutral">
              <b className="font-semibold">{t('profile.rolesCard.duties.title', { name: staff.firstName, lead: roleName('Principal'), accounts: roleName('Accountant') })}</b> {t('profile.rolesCard.duties.body')}
            </Callout>
          </div>
        )}
      </>
    )
  }

  return (
    <>
      <PCard
        title={t('profile.rolesCard.title')}
        caption={schoolName}
        aside={canAddNow ? <HeadLink onClick={() => setAdding(true)}>{t('profile.rolesCard.add')}</HeadLink> : undefined}
      >
        {body}
      </PCard>
      {adding && staff.userId && (
        <AddRoleDialog staff={staff} userId={staff.userId} schoolId={schoolId} schoolName={schoolName} held={names} onClose={() => setAdding(false)} />
      )}
    </>
  )
}

export function AddRoleDialog({ staff, userId, schoolId, schoolName, held, onClose }: {
  staff: RoleStaff
  userId: string
  schoolId: string
  schoolName?: string
  held: readonly string[]
  onClose: () => void
}) {
  const { t } = useTranslation('people')
  const mutation = useAddSchoolRole()
  const [role, setRole] = useState<SignInRole | null>(null)
  const [refused, setRefused] = useState<string | null>(null)
  const name = `${staff.firstName} ${staff.lastSurname}`
  const roleName = (r: string) => t(`lifecycle.schoolRole.${r}`, { defaultValue: r })

  const submit = () => {
    if (!role) return
    setRefused(null)
    mutation.mutate(
      { userId, data: { schoolId, role } },
      {
        onSuccess: () => {
          toast.success(t('profile.rolesCard.added', { name, role: roleName(role) }))
          onClose()
        },
        onError: (err) => {
          const { status } = readApiError(err)
          setRefused(isCode(err, 'DELEGATION_DENIED') || status === 403 ? t('profile.rolesCard.refused') : status === 409 ? t('profile.rolesCard.already', { name: staff.firstName, role: roleName(role) }) : t('profile.rolesCard.failed'))
        },
      },
    )
  }

  return (
    <Modal
      open
      presentation="auto"
      size="xl"
      sheetHeight="auto"
      onClose={() => !mutation.isPending && onClose()}
      title={t('profile.rolesCard.addTitle', { name })}
      description={schoolName ? t('profile.rolesCard.addSub', { school: schoolName }) : undefined}
      icon={<Avatar name={name || '?'} src={avatarUrl('staff', staff.staffId)} size="lg" />}
      footer={
        <>
          <span className="mr-auto min-w-0 flex-1 text-xs leading-4 text-[rgb(var(--text-tertiary))]">{t('profile.rolesCard.addNote')}</span>
          <button type="button" className={cn(BTN, 'border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))]')} onClick={onClose} disabled={mutation.isPending}>{t('actions.cancel')}</button>
          <button type="button" className={cn(BTN, 'bg-[rgb(var(--action-primary-bg))] text-[rgb(var(--action-primary-fg))] hover:bg-[rgb(var(--action-primary-bg-hover))]')} onClick={submit} disabled={!role || mutation.isPending}>{t('profile.rolesCard.add')}</button>
        </>
      }
    >
      <div className="flex flex-col gap-3.5">
      {refused && <InlineAlert variant="danger">{refused}</InlineAlert>}
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t('profile.rolesCard.pick')}>
        {addableRoles(held).map((r) => (
          <ChoiceChip key={r} on={role === r} tone="neutral" icon={ROLE_ICON[r]} onClick={() => setRole(r)}>
            {roleName(r)}
          </ChoiceChip>
        ))}
      </div>
      </div>
    </Modal>
  )
}
