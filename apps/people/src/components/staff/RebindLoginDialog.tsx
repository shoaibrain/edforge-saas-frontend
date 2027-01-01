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
import { isUnansweredWrite, readApiError } from '@edforge/api-client/errors'
import { Button, Drawer, InlineAlert } from '@edforge/ui'
import { Combobox } from '@edforge/ui/forms'
import type { StaffResponseDto } from '@aibrains/shared-types'
import { staffKeys, useStaffDetail } from '../../hooks/useStaff'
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

export function RebindLoginDialog({ staff: opened, onClose }: RebindLoginDialogProps) {
  const { t } = useTranslation('people')
  const queryClient = useQueryClient()
  // Read again on every opening. The login on the record is known only while the latest read is in:
  // a switch that failed, or whose answer was lost, may have changed it.
  const record = useStaffDetail(opened.staffId, { staleTime: 0, refetchOnMount: 'always' })
  const staff = record.data ?? opened
  const known = record.isFetchedAfterMount && !record.isError && record.fetchStatus === 'idle'
  const readFailed = record.fetchStatus !== 'fetching' && (record.isError || record.fetchStatus === 'paused')
  const [targetUserId, setTargetUserId] = useState<string | null>(null)
  const [refusal, setRefusal] = useState<{ text: string; tone: 'danger' | 'warning' } | null>(null)
  // The server also asks for the confirmation when a disabled login signed in before. It asked
  // about one login: after a half-finished switch the record holds another.
  const [askedAbout, setAskedAbout] = useState<string>()
  const serverAsksConfirm = !!staff.userId && askedAbout === staff.userId

  // Under `users`, so that any account write refreshes it.
  const accounts = useQuery({
    queryKey: ['users', 'switch-login', staff.staffId],
    queryFn: () => listSwitchableAccounts(staff.staffId),
    staleTime: 0,
  })
  // The record's own login stays listed: choosing it again finishes a switch whose school roles failed.
  const users = accounts.data?.users ?? []
  const target = users.find((u) => u.userId === targetUserId)
  const currentId = known ? staff.userId : undefined
  const isCurrent = !!target && target.userId === currentId
  const used = !isCurrent && (staff.accessStatus === 'active' || serverAsksConfirm)

  const mutation = useMutation({
    // Offline fails at once and says so; a switch is never held back to be sent later.
    networkMode: 'always',
    mutationFn: (userId: string) =>
      rebindStaffLogin(staff.staffId, { targetUserId: userId, confirmUnlinkActive: used || undefined }),
    onSuccess: (res) => {
      toast.success(t('switchLogin.done', { name: staff.firstName, email: res.email }))
      onClose()
    },
    onError: (err) => {
      const { code, status } = readApiError(err)
      if (code === 'OLD_LOGIN_ACTIVE') setAskedAbout(staff.userId)
      // No answer, or a gateway that gave up waiting: the login may have been switched.
      const unanswered = isUnansweredWrite(err) || [408, 502, 504].includes(status ?? 0)
      setRefusal(
        unanswered
          ? { text: t('switchLogin.unanswered'), tone: 'warning' }
          : { text: t(`switchLogin.refusal.${code && REFUSALS.includes(code) ? code : 'other'}`), tone: 'danger' },
      )
    },
    onSettled: () => {
      for (const queryKey of [staffKeys.all, ['people'], ['users']]) void queryClient.invalidateQueries({ queryKey })
    },
  })

  const name = `${staff.firstName} ${staff.lastSurname}`.trim()

  return (
    <Drawer
      open
      presentation="auto"
      sheetHeight="auto"
      onClose={() => { if (!mutation.isPending) onClose() }}
      title={t('switchLogin.title', { name: staff.firstName })}
      description={t('switchLogin.description')}
      footer={
        <div className="flex w-full flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={onClose} disabled={mutation.isPending}>{t('switchLogin.cancel')}</Button>
          <Button
            onClick={() => { if (target) { setRefusal(null); mutation.mutate(target.userId) } }}
            disabled={!target || !known || mutation.isPending}
            isLoading={mutation.isPending}
          >
            {t(serverAsksConfirm ? 'switchLogin.submitUnlink' : 'switchLogin.submit')}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        {refusal && <InlineAlert variant={refusal.tone}>{refusal.text}</InlineAlert>}

        {(accounts.isError || readFailed) && (
          <InlineAlert variant="danger">
            <span className="flex flex-wrap items-center justify-between gap-3">
              {t(readFailed ? 'switchLogin.recordFailed' : 'switchLogin.loadFailed')}
              <Button variant="outline" size="sm" onClick={() => { void record.refetch(); void accounts.refetch() }}>{t('switchLogin.retry')}</Button>
            </span>
          </InlineAlert>
        )}

        {!accounts.isError && (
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
                u.userId === currentId && t('switchLogin.current'),
                u.globalRole === 'TenantAdmin' && t('switchLogin.admin'),
                u.accountStatus && u.accountStatus !== 'active' && t('switchLogin.invited'),
              ].filter(Boolean).join(' · '),
            }))}
            filterOption={(option, query) => `${option.label} ${option.description}`.toLowerCase().includes(query.trim().toLowerCase())}
          />
        )}

        {target && known && (
          <section aria-label={t('switchLogin.what')} className="flex flex-col gap-1.5">
            <h3 className="text-sm font-semibold text-[rgb(var(--text-primary))]">{t('switchLogin.what')}</h3>
            <ul className="list-disc pl-5 text-sm text-[rgb(var(--text-secondary))]">
              {isCurrent ? (
                <li>{t('switchLogin.effectAgain', { name, email: target.email })}</li>
              ) : (
                <>
                  <li>{t('switchLogin.effectOld', { email: staff.email })}</li>
                  <li>{t('switchLogin.effectEmail', { name, email: target.email })}</li>
                  <li>{t('switchLogin.effectRoles', { name, email: target.email })}</li>
                </>
              )}
            </ul>
            {used && <InlineAlert variant="warning">{t('switchLogin.used')}</InlineAlert>}
          </section>
        )}
      </div>
    </Drawer>
  )
}
