/**
 * Profile › Sign-in: the roles at this school, the login email while it can
 * still change, two-step sign-in and the devices signed in, then the
 * employment history. Leaders and the person only (D-19).
 */
import { shownEmail } from '@edforge/types'
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { StaffResponseDto } from '@aibrains/shared-types'
import { useTranslation } from '@edforge/i18n'
import { usePermission } from '@edforge/abac'
import { Button, ConfirmSheet } from '@edforge/ui'
import { peopleService } from '../../services/people.service'
import { retryNewLogin } from '../../hooks'
import { EmploymentHistory } from '../staff'
import { SchoolRolesCard } from './SchoolRolesCard'
import { SecuritySection } from './SecuritySection'

export function ProfileSignIn({ staff, name, schoolId, schoolName, isLead, canAddRole, onChangeEmail, onGiveLogin }: {
  staff: StaffResponseDto
  name: string
  schoolId: string
  schoolName?: string
  isLead: boolean
  canAddRole: boolean
  onChangeEmail?: () => void
  onGiveLogin?: () => void
}) {
  const { t } = useTranslation('people')
  const queryClient = useQueryClient()
  const userId = staff.userId
  const security = useQuery({
    queryKey: ['user', userId, 'security'],
    queryFn: () => peopleService.getUserSecurity(userId!),
    enabled: !!userId,
    retry: retryNewLogin,
    retryDelay: 3_000,
  })
  const sessions = useQuery({
    queryKey: ['user', userId, 'sessions'],
    queryFn: () => peopleService.getUserSessions(userId!),
    enabled: !!userId,
  })
  // Ending every session is TenantAdmin-only (delete:staff), as on the server (S4.6).
  const canTerminate = usePermission('delete', 'staff')
  const [ending, setEnding] = useState(false)
  const terminate = useMutation({
    mutationFn: () => peopleService.revokeUserSessions(userId!),
    onSuccess: (res) => {
      toast.success(t('detail.security.terminateSuccess', { count: res.revokedCount }))
      void queryClient.invalidateQueries({ queryKey: ['user', userId, 'sessions'] })
      setEnding(false)
    },
    onError: () => toast.error(t('detail.security.terminateError')),
  })

  return (
    <div className="flex flex-col gap-5">
      {isLead && <SchoolRolesCard staff={staff} schoolId={schoolId} schoolName={schoolName} canAdd={canAddRole} />}
      {onChangeEmail && (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[rgb(var(--background-secondary))] px-5 py-4">
          <div className="min-w-0">
            <p className="m-0 font-semibold text-[rgb(var(--text-primary))]">{t('changeEmail.card.title')}</p>
            <p className="m-0 mt-0.5 text-sm text-[rgb(var(--text-secondary))]">
              {shownEmail(staff.email) ? t('changeEmail.card.body', { email: shownEmail(staff.email), name: staff.firstName }) : t('changeEmail.card.placeholder', { name: staff.firstName })}
            </p>
          </div>
          <Button size="sm" variant="outline" onClick={onChangeEmail}>
            {t('changeEmail.action')}
          </Button>
        </section>
      )}
      {userId ? (
        <SecuritySection
          security={security.data}
          sessions={sessions.data?.sessions}
          isLoading={security.isLoading || sessions.isLoading}
          canTerminate={canTerminate}
          onTerminateAll={() => setEnding(true)}
        />
      ) : (
        <section className="rounded-2xl bg-[rgb(var(--background-secondary))] px-6 py-10 text-center">
          <p className="m-0 font-semibold text-[rgb(var(--text-primary))]">{t('profile.access.noLogin', { name: staff.firstName })}</p>
          <p className="m-0 mt-1 text-sm text-[rgb(var(--text-secondary))]">{t('profile.access.noLoginHint')}</p>
          {onGiveLogin && (
            <Button className="mt-4" onClick={onGiveLogin}>
              {t('staffLook.do.giveLogin')}
            </Button>
          )}
        </section>
      )}
      <EmploymentHistory staff={staff} />
      <ConfirmSheet
        open={ending}
        title={t('detail.security.terminateConfirmTitle')}
        body={t('detail.security.terminateConfirmBody', { name })}
        confirmLabel={t('detail.security.terminateConfirm')}
        cancelLabel={t('detail.security.cancel')}
        tone="danger"
        busy={terminate.isPending}
        onConfirm={() => terminate.mutate()}
        onCancel={() => setEnding(false)}
      />
    </div>
  )
}
