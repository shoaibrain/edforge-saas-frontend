/**
 * The list's bulk actions on the selected people: change their global role,
 * or disable their accounts. There is no bulk endpoint, so each person is one
 * request; whoever the server refuses is listed afterwards with the reason.
 */

import { useMemo, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { readApiError } from '@edforge/api-client/errors'
import { Button, InlineAlert, Modal, ModalFooter, RadioGroup } from '@edforge/ui'
import type { GlobalRole } from '@edforge/types'
import { userKeys } from '@/hooks/useUsers'
import { GLOBAL_ROLE_CHOICES, accessRefusal, bulkEligible, firstNameOf, personName, type BulkSkip, type Translate } from '@/lib/users-access'
import { changeGlobalRole, updateUser, type UserListItem } from '@/services/users.service'

interface Failure {
  user: UserListItem
  text: string
}

function useBulkRun<R>(t: Translate, run: (user: UserListItem) => Promise<R>) {
  const queryClient = useQueryClient()
  const [running, setRunning] = useState(false)
  const [failed, setFailed] = useState<Failure[]>([])
  const apply = async (users: readonly UserListItem[]) => {
    setRunning(true)
    const results = await Promise.allSettled(users.map(run))
    void queryClient.invalidateQueries({ queryKey: userKeys.all })
    const done = results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []))
    const failures = results.flatMap((r, i): Failure[] =>
      r.status === 'rejected' ? [{ user: users[i], text: accessRefusal(r.reason, t, firstNameOf(users[i]))?.text ?? readApiError(r.reason).message }] : [],
    )
    setFailed(failures)
    setRunning(false)
    return { done, failures }
  }
  return { apply, running, failed }
}

interface BulkDialogProps {
  /** The selection when the dialog opened. */
  users: readonly UserListItem[]
  currentUserId: string
  t: Translate
  onClose: () => void
  /** Someone was changed: the page clears its selection. */
  onDone: () => void
}

function BulkBody({
  rows,
  skipped,
  failed,
  t,
  children,
}: {
  rows: { user: UserListItem; detail: string }[]
  skipped: { user: UserListItem; reason: BulkSkip }[]
  failed: Failure[]
  t: Translate
  children?: ReactNode
}) {
  if (failed.length > 0) {
    return (
      <InlineAlert variant="danger" title={t('usersAccess.bulk.failed', { count: failed.length })}>
        <ul className="mt-1 flex flex-col gap-1">
          {failed.map((f) => (
            <li key={f.user.userId}>
              <span className="font-medium">{personName(f.user)}</span>: {f.text}
            </li>
          ))}
        </ul>
      </InlineAlert>
    )
  }
  return (
    <div className="flex flex-col gap-4">
      {children}
      {rows.length > 0 && (
        <ul className="flex max-h-40 flex-col gap-1 overflow-y-auto rounded-lg border border-[rgb(var(--border-secondary))] p-2">
          {rows.map(({ user, detail }) => (
            <li key={user.userId} className="flex items-center justify-between gap-2 px-2 py-1 text-sm">
              <span className="truncate text-[rgb(var(--text-primary))]">{personName(user)}</span>
              <span className="flex-shrink-0 truncate text-xs text-[rgb(var(--text-tertiary))]">{detail}</span>
            </li>
          ))}
        </ul>
      )}
      {skipped.length > 0 && (
        <p className="text-xs text-[rgb(var(--text-secondary))]">
          {t('usersAccess.bulk.notIncluded', {
            list: skipped.map((s) => `${personName(s.user)} (${t(`usersAccess.bulk.skip.${s.reason}`)})`).join(', '),
          })}
        </p>
      )}
    </div>
  )
}

export function BulkChangeRoleDialog({ users, currentUserId, t, onClose, onDone }: BulkDialogProps) {
  const [target, setTarget] = useState<GlobalRole>('StandardUser')
  const { eligible, skipped } = useMemo(() => bulkEligible(users, currentUserId, target), [users, currentUserId, target])
  const { apply, running, failed } = useBulkRun(t, (user) => changeGlobalRole(user.userId, target))
  const to = t(`usersAccess.globalRole.${target}`)

  const submit = async () => {
    const { done, failures } = await apply(eligible)
    if (done.length > 0) {
      const revoked = done.reduce((sum, r) => sum + r.sessionsRevoked, 0)
      const message = t('usersAccess.bulk.role.done', { count: done.length })
      if (revoked > 0) toast.success(message, { description: t('usersAccess.roleChange.signedOut', { count: revoked }) })
      else toast.success(message)
      onDone()
    }
    if (failures.length === 0) onClose()
  }

  return (
    <Modal presentation="auto" open onClose={() => !running && onClose()} title={t('usersAccess.bulk.role.title', { count: eligible.length })} description={t('usersAccess.roleChange.intro')} size="lg">
      <BulkBody rows={eligible.map((user) => ({ user, detail: `${t(`usersAccess.globalRole.${user.globalRole}`)} → ${to}` }))} skipped={skipped} failed={failed} t={t}>
        <RadioGroup
          aria-label={t('usersAccess.col.globalRole')}
          variant="card"
          value={target}
          onChange={(v) => setTarget(v as GlobalRole)}
          options={GLOBAL_ROLE_CHOICES.map((r) => ({ value: r, label: t(`usersAccess.globalRole.${r}`), description: t(`usersAccess.globalRoleHelp.${r}`) }))}
        />
        <InlineAlert variant="warning">{t('usersAccess.bulk.role.notice')}</InlineAlert>
      </BulkBody>
      <ModalFooter>
        {failed.length > 0 ? (
          <Button variant="outline" onClick={onClose}>{t('usersAccess.dialog.close')}</Button>
        ) : (
          <>
            <Button variant="outline" onClick={onClose} disabled={running}>{t('usersAccess.dialog.cancel')}</Button>
            <Button onClick={() => void submit()} disabled={eligible.length === 0} isLoading={running}>{t(`usersAccess.roleChange.submit.${target}`)}</Button>
          </>
        )}
      </ModalFooter>
    </Modal>
  )
}

export function BulkDisableDialog({ users, currentUserId, t, onClose, onDone }: BulkDialogProps) {
  const { eligible, skipped } = useMemo(() => bulkEligible(users, currentUserId, 'disable'), [users, currentUserId])
  const { apply, running, failed } = useBulkRun(t, (user) => updateUser(user.userId, { status: 'inactive' }))

  const submit = async () => {
    const { done, failures } = await apply(eligible)
    if (done.length > 0) {
      toast.success(t('usersAccess.bulk.disable.done', { count: done.length }))
      onDone()
    }
    if (failures.length === 0) onClose()
  }

  return (
    <Modal presentation="auto" open onClose={() => !running && onClose()} title={t('usersAccess.bulk.disable.title', { count: eligible.length })} description={t('usersAccess.bulk.disable.body')} size="md">
      <BulkBody rows={eligible.map((user) => ({ user, detail: user.email }))} skipped={skipped} failed={failed} t={t} />
      <ModalFooter>
        {failed.length > 0 ? (
          <Button variant="outline" onClick={onClose}>{t('usersAccess.dialog.close')}</Button>
        ) : (
          <>
            <Button variant="outline" onClick={onClose} disabled={running}>{t('usersAccess.dialog.cancel')}</Button>
            <Button variant="danger" onClick={() => void submit()} disabled={eligible.length === 0} isLoading={running}>
              {t('usersAccess.bulk.disable.submit', { count: eligible.length })}
            </Button>
          </>
        )}
      </ModalFooter>
    </Modal>
  )
}
