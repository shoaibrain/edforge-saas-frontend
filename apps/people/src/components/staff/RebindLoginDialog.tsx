/**
 * Move a staff record to another account in the workspace (an organization
 * admin who also teaches, or an invite sent to the wrong address). Choose the
 * account, read what changes, then switch. Callers offer it to an organization
 * admin only; the server refuses everyone else.
 */
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { readApiError } from '@edforge/api-client/errors'
import { Button, Drawer, InlineAlert } from '@edforge/ui'
import { Combobox } from '@edforge/ui/forms'
import type { StaffResponseDto } from '@aibrains/shared-types'
import { invalidatePeople } from '../../hooks/useStaff'
import { listSwitchableAccounts, rebindStaffLogin } from '../../services/staff.service'

export interface RebindLoginDialogProps {
  staff: Pick<StaffResponseDto, 'staffId' | 'firstName' | 'lastSurname' | 'email' | 'userId' | 'accessStatus'>
  onClose: () => void
}

const REFUSALS = [
  'OLD_LOGIN_ACTIVE',
  'CANNOT_UNLINK_SELF',
  'USER_DISABLED',
  'STAFF_USER_LINK_CONFLICT',
  'EMAIL_IN_USE',
  'EMAIL_IS_STUDENT_LOGIN',
  'STAFF_NOT_ACTIVE',
  'ROLE_SYNC_FAILED',
]

export function RebindLoginDialog({ staff, onClose }: RebindLoginDialogProps) {
  const { t } = useTranslation('people')
  const queryClient = useQueryClient()
  // As opened: a refresh after a half-finished switch must not rewrite what is being read.
  const [before] = useState(staff)
  const [targetUserId, setTargetUserId] = useState<string | null>(null)
  const [refusal, setRefusal] = useState<string | null>(null)
  // The server also asks for the confirmation when a disabled login signed in before.
  const [serverAsksConfirm, setServerAsksConfirm] = useState(false)
  const used = before.accessStatus === 'active' || serverAsksConfirm

  // Under `users`, so that any account write refreshes it.
  const accounts = useQuery({
    queryKey: ['users', 'switch-login', before.staffId],
    queryFn: () => listSwitchableAccounts(before.staffId),
    staleTime: 0,
  })
  const users = (accounts.data?.users ?? []).filter((u) => u.userId !== before.userId || u.userId === targetUserId)
  const target = users.find((u) => u.userId === targetUserId)

  const mutation = useMutation({
    mutationFn: (userId: string) =>
      rebindStaffLogin(before.staffId, { targetUserId: userId, confirmUnlinkActive: used || undefined }),
    onSuccess: (res) => {
      toast.success(t('switchLogin.done', { name: before.firstName, email: res.email }))
      onClose()
    },
    onError: (err) => {
      const { code } = readApiError(err)
      if (code === 'OLD_LOGIN_ACTIVE') setServerAsksConfirm(true)
      setRefusal(t(`switchLogin.refusal.${code && REFUSALS.includes(code) ? code : 'other'}`))
    },
    onSettled: () => invalidatePeople(queryClient),
  })

  const name = `${before.firstName} ${before.lastSurname}`.trim()

  return (
    <Drawer
      open
      presentation="auto"
      sheetHeight="auto"
      onClose={() => { if (!mutation.isPending) onClose() }}
      title={t('switchLogin.title', { name: before.firstName })}
      description={t('switchLogin.description')}
      footer={
        <div className="flex w-full flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={onClose} disabled={mutation.isPending}>{t('switchLogin.cancel')}</Button>
          <Button
            onClick={() => { if (target) { setRefusal(null); mutation.mutate(target.userId) } }}
            disabled={!target || mutation.isPending}
            isLoading={mutation.isPending}
          >
            {t(serverAsksConfirm ? 'switchLogin.submitUnlink' : 'switchLogin.submit')}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        {refusal && <InlineAlert variant="danger">{refusal}</InlineAlert>}

        {accounts.isError ? (
          <InlineAlert variant="danger">
            <span className="flex flex-wrap items-center justify-between gap-3">
              {t('switchLogin.loadFailed')}
              <Button variant="outline" size="sm" onClick={() => void accounts.refetch()}>{t('switchLogin.retry')}</Button>
            </span>
          </InlineAlert>
        ) : (
          <Combobox
            label={t('switchLogin.account')}
            optionalText=""
            placeholder={t('switchLogin.search')}
            emptyMessage={t('switchLogin.none')}
            loading={accounts.isPending}
            helperText={accounts.data && !accounts.data.complete ? t('switchLogin.incomplete') : undefined}
            value={targetUserId}
            onChange={(next) => { setTargetUserId(next); setRefusal(null) }}
            options={users.map((u) => ({
              value: u.userId,
              label: `${u.firstName ?? ''} ${u.lastName ?? ''}`.trim() || u.email,
              description: [
                u.email,
                u.globalRole === 'TenantAdmin' && t('switchLogin.admin'),
                u.accountStatus && u.accountStatus !== 'active' && t('switchLogin.invited'),
              ].filter(Boolean).join(' · '),
            }))}
            filterOption={(option, query) => `${option.label} ${option.description}`.toLowerCase().includes(query.trim().toLowerCase())}
          />
        )}

        {target && (
          <section aria-label={t('switchLogin.what')} className="flex flex-col gap-1.5">
            <h3 className="text-sm font-semibold text-[rgb(var(--text-primary))]">{t('switchLogin.what')}</h3>
            <ul className="list-disc pl-5 text-sm text-[rgb(var(--text-secondary))]">
              <li>{t('switchLogin.effectOld', { email: before.email })}</li>
              <li>{t('switchLogin.effectEmail', { name, email: target.email })}</li>
              <li>{t('switchLogin.effectRoles', { name, email: target.email })}</li>
            </ul>
            {used && <InlineAlert variant="warning">{t('switchLogin.used')}</InlineAlert>}
          </section>
        )}
      </div>
    </Drawer>
  )
}
