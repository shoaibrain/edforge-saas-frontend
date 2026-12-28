/**
 * P4 Sign-in and roles on a phone (`?tab=access`, #717 plan §4 B1): the
 * sign-in state with Send again, two-step sign-in, then the two role lists
 * that never merge: what they do at school (the job) and what they can open in
 * EdForge (sign-in roles and where each comes from). Add a role opens a sheet.
 */
import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { useIsSchoolLead, useIsTenantAdmin } from '@edforge/abac'
import { Button, EmptyState, GroupedList, ListRow, MobilePageFrame } from '@edforge/ui'
import { useUserRoles, invalidatePeople, retryNewLogin } from '../../hooks'
import { useSchools } from '../../hooks/useSchools'
import { useStaffRights } from '../../hooks/useStaffRights'
import { peopleService } from '../../services/people.service'
import { staffService } from '../../services/staff.service'
import { jobKey, rolesAt } from '../../lib/people'
import { canGiveLogin } from '../../lib/staff-lifecycle'
import { daysAgo } from '../../components/staff-list/quick-action'
import { GiveLoginDialog, resendFailed, useChangeLoginEmailAction } from '../../components/staff'
import { AddRoleDialog } from '../../components/profile/SchoolRolesCard'
import { usePerson } from './person'
import { usePush } from './push'
import { backTo } from '@edforge/config/back'

export function PhoneSignIn({ staffId }: { staffId: string }) {
  const { t, i18n } = useTranslation('people')
  const qc = useQueryClient()
  const push = usePush()
  const { schoolId, staff, row, roster, loading, error, refetch } = usePerson(staffId)
  const isAdmin = useIsTenantAdmin()
  const isLead = useIsSchoolLead(schoolId)
  const { schoolMap } = useSchools()
  // Sign-in and history are confidential: the school's leads, an admin and the person themselves (16 Dec).
  const confidential = useStaffRights(schoolId).seesConfidential(staff)
  const userId = confidential ? staff?.userId : undefined
  const security = useQuery({ queryKey: ['user', userId, 'security'], queryFn: () => peopleService.getUserSecurity(userId!), enabled: !!userId && isLead, retry: retryNewLogin, retryDelay: 3_000 })
  const roles = useUserRoles(userId, isLead)
  const changeEmail = useChangeLoginEmailAction(staff)
  const [dialog, setDialog] = useState<null | 'login' | 'role'>(null)
  const [sending, setSending] = useState(false)

  const back = backTo(row?.name || t('staffList.title'), `/people/staff/${staffId}`)
  const title = t('profile.phone.tab.access')
  if (loading || error || !staff || !row) {
    return <MobilePageFrame chrome="pushed" hideTabBar title={title} back={back} state={error || (!loading && !staff) ? 'error' : 'loading'} onRetry={refetch}>{null}</MobilePageFrame>
  }

  if (!confidential) {
    return <MobilePageFrame chrome="pushed" hideTabBar title={title} back={back}><EmptyState size="card" title={t('profile.private', { name: staff.firstName || row.name })} /></MobilePageFrame>
  }

  const here = schoolId ?? staff.primarySchoolId
  const schoolName = schoolMap.get(here) ?? staff.primarySchoolName ?? ''
  const roleName = (r: string) => t(`lifecycle.schoolRole.${r}`, { defaultValue: r })
  const ago = (iso?: string | null) => daysAgo(t, iso ?? undefined, roster.today, i18n.language)
  const sendAgain = async () => {
    if (!userId) return
    setSending(true)
    try {
      await staffService.sendInvitation(userId)
      toast.success(t('staffLook.sent', { name: row.name }))
      invalidatePeople(qc)
    } catch (err) {
      resendFailed(err, { t, queryClient: qc, changeEmail: changeEmail.open })
    } finally {
      setSending(false)
    }
  }

  const signIn = (() => {
    if (!userId || row.login === 'none')
      return { title: t('profile.phone.signIn.none'), sub: undefined, action: isAdmin && canGiveLogin(staff) ? { label: t('staffLook.do.giveLogin'), run: () => setDialog('login') } : undefined }
    if (row.login === 'invited') {
      const when = ago(row.account?.lastInvitedAt)
      return { title: when ? t('profile.phone.signIn.invitedAgo', { when }) : t('login.invited'), sub: <span className="text-[rgb(var(--state-warning-fg))]">{t('profile.phone.signIn.notYet')}</span>, action: isAdmin ? { label: t('profile.phone.signIn.sendAgain'), run: () => void sendAgain() } : undefined }
    }
    if (row.login === 'disabled') return { title: t('profile.phone.signIn.off'), sub: undefined, action: undefined }
    const last = ago(security.data?.lastLoginAt ?? row.account?.lastLoginAt)
    return { title: t('profile.phone.signIn.active'), sub: last ? t('profile.phone.signIn.lastIn', { when: last }) : undefined, action: undefined }
  })()

  const assignment = (staff.schoolAssignments ?? []).find((a) => a.schoolId === here && !a.endDate)
  const { held, names: heldNames, addable } = rolesAt(roles.data, here)
  const orgAdmin = (roles.data as { globalRole?: string } | undefined)?.globalRole === 'TenantAdmin'
  const canAddRole = isAdmin && row.onStaff && !!userId && roles.isSuccess && addable.length > 0

  return (
    <MobilePageFrame chrome="pushed" hideTabBar title={title} back={back}>
      <GroupedList header={t('profile.phone.signIn.header')}>
        <ListRow
          title={signIn.title}
          subtitle={signIn.sub}
          control={
            signIn.action ? (
              <Button variant="ghost" onClick={signIn.action.run} isLoading={sending} className="text-base font-semibold text-[rgb(var(--tint))]">
                {signIn.action.label}
              </Button>
            ) : undefined
          }
        />
        {changeEmail.open && <ListRow title={t('changeEmail.action')} subtitle={t('changeEmail.rowHint')} onPress={changeEmail.open} />}
        {userId && security.isSuccess && typeof security.data.mfaEnabled === 'boolean' && <ListRow title={t('profile.phone.signIn.twoStep')} value={security.data.mfaEnabled ? t('profile.phone.on') : t('profile.phone.off')} />}
      </GroupedList>

      <GroupedList header={t('profile.phone.atSchool')} footer={t('profile.phone.atSchoolFooter')}>
        <ListRow title={t('profile.phone.job')} value={t(jobKey(staff.role), { defaultValue: staff.role })} />
        {schoolName && <ListRow title={schoolName} value={assignment ? t(jobKey(assignment.role), { defaultValue: assignment.role }) : undefined} {...push({ to: '/staff/$staffId', params: { staffId }, search: { tab: 'work' } })} />}
      </GroupedList>

      {isLead && userId && (
        <GroupedList header={t('profile.phone.inEdforge')} footer={t('profile.phone.inEdforgeFooter')}>
          {orgAdmin && <ListRow title={t('profile.phone.orgAdmin')} value={t('profile.phone.everySchool')} />}
          {roles.isError ? (
            <ListRow title={t('profile.rolesCard.loadFailed')} value={t('profile.rolesCard.retry')} onPress={() => void roles.refetch()} accessory="none" />
          ) : roles.isSuccess ? (
            <ListRow
              title={
                <span className="flex flex-col">
                  <span>{schoolName}</span>
                  {held.length === 0 ? (
                    <span className="text-sm text-[rgb(var(--text-secondary))]">{t('profile.rolesCard.none', { name: staff.firstName })}</span>
                  ) : (
                    held.map((h) => (
                      <span key={h.role} className="text-sm text-[rgb(var(--text-secondary))]">
                        {[roleName(h.role), ...h.sources.map((s) => t(`profile.rolesCard.source.${s}`).toLowerCase())].join(' · ')}
                      </span>
                    ))
                  )}
                </span>
              }
            />
          ) : (
            <ListRow title={schoolName} subtitle={t('staffList.loading')} />
          )}
          {canAddRole && (
            <li>
              <button type="button" onClick={() => setDialog('role')} className="flex min-h-12 w-full items-center gap-3 border-0 bg-transparent px-4 text-left text-base font-medium text-[rgb(var(--tint))]">
                <Plus className="h-5 w-5" aria-hidden="true" />
                {t('profile.phone.addRole')}
              </button>
            </li>
          )}
        </GroupedList>
      )}

      {changeEmail.dialog}
      {dialog === 'login' && <GiveLoginDialog staff={staff} row={row} onClose={() => setDialog(null)} />}
      {dialog === 'role' && userId && <AddRoleDialog staff={staff} userId={userId} schoolId={here} schoolName={schoolName} held={heldNames} onClose={() => setDialog(null)} />}
    </MobilePageFrame>
  )
}
