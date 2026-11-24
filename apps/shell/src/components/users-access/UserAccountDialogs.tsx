/** The row menu's dialogs: change the global role, and activate, deactivate, suspend or delete an account. */

import { useState } from 'react'
import { motion } from 'framer-motion'
import { AlertTriangle, Loader2, ShieldCheck, X } from 'lucide-react'
import { toast } from 'sonner'
import { readApiError } from '@edforge/api-client/errors'
import { Button, Select } from '@edforge/ui'
import type { GlobalRole } from '@edforge/types'
import { useChangeGlobalRole, useDeleteUser, useUpdateUserStatus } from '@/hooks/useUsers'
import { GLOBAL_ROLES, personName, type Translate } from '@/lib/users-access'
import type { UserResponseDto } from '@/services/users.service'
import type { AccountAction } from './PersonParts'

export function ChangeRoleModal({ user, t, onClose }: { user: UserResponseDto; t: Translate; onClose: () => void }) {
  const [newRole, setNewRole] = useState<GlobalRole>(user.globalRole)
  const mutation = useChangeGlobalRole()

  const handleSubmit = () => {
    if (newRole === user.globalRole) return
    mutation.mutate({ userId: user.userId, newRole }, { onSuccess: onClose })
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[rgb(var(--background-overlay)/0.50)]">
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="change-role-title"
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-[rgb(var(--background-primary))] rounded-xl border border-[rgb(var(--border-primary))] shadow-xl w-full max-w-md mx-4 p-6"
      >
        <div className="flex items-center justify-between mb-4">
          <h3 id="change-role-title" className="text-lg font-semibold text-[rgb(var(--text-primary))]">{t('usersAccess.dialog.changeRole.title')}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('usersAccess.dialog.close')}
            className="p-1 rounded-md text-[rgb(var(--text-tertiary))] hover:text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))] transition-colors"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <p className="text-sm text-[rgb(var(--text-secondary))] mb-4">
          {t('usersAccess.dialog.changeRole.body', { name: personName(user) })}
        </p>

        <Select
          aria-label={t('usersAccess.dialog.changeRole.role')}
          className="w-full mb-6"
          value={newRole}
          onChange={(v) => { if (v) setNewRole(v as GlobalRole) }}
          options={GLOBAL_ROLES.map((r) => ({ value: r, label: t(`usersAccess.globalRole.${r}`) }))}
        />

        <div className="flex justify-end gap-3">
          <Button variant="outline" onClick={onClose}>{t('usersAccess.dialog.cancel')}</Button>
          <Button
            onClick={handleSubmit}
            disabled={mutation.isPending || newRole === user.globalRole}
            isLoading={mutation.isPending}
          >
            <ShieldCheck className="w-4 h-4 mr-1.5" aria-hidden="true" />
            {t('usersAccess.dialog.changeRole.submit')}
          </Button>
        </div>
      </motion.div>
    </div>
  )
}

const ACTION_COLOR: Record<AccountAction, string> = {
  activate: 'bg-[rgb(var(--state-success-fg))] hover:bg-[rgb(var(--state-success-fg))]',
  deactivate: 'bg-[rgb(var(--state-warning-fg))] hover:brightness-95',
  suspend: 'bg-[rgb(var(--action-danger-bg))] hover:brightness-95',
  delete: 'bg-[rgb(var(--action-danger-bg))] hover:brightness-95',
}

const NEXT_STATUS: Record<Exclude<AccountAction, 'delete'>, 'active' | 'inactive' | 'suspended'> = {
  activate: 'active',
  deactivate: 'inactive',
  suspend: 'suspended',
}

export function ConfirmActionModal({ user, action, t, onClose }: { user: UserResponseDto; action: AccountAction; t: Translate; onClose: () => void }) {
  const statusMutation = useUpdateUserStatus()
  const deleteMutation = useDeleteUser()
  const isPending = statusMutation.isPending || deleteMutation.isPending

  const handleConfirm = () => {
    if (action === 'delete') deleteMutation.mutate(user.userId, { onSuccess: onClose })
    else
      statusMutation.mutate(
        { userId: user.userId, status: NEXT_STATUS[action] },
        {
          onSuccess: () => {
            toast.success(t(`usersAccess.toast.status.${NEXT_STATUS[action]}`))
            onClose()
          },
          onError: (err) => toast.error(readApiError(err).message),
        },
      )
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[rgb(var(--background-overlay)/0.50)]">
      <motion.div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="account-action-title"
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-[rgb(var(--background-primary))] rounded-xl border border-[rgb(var(--border-primary))] shadow-xl w-full max-w-md mx-4 p-6"
      >
        <div className="flex items-center gap-3 mb-4">
          <div className="p-2 rounded-full bg-[rgb(var(--state-danger-bg)/0.18)]">
            <AlertTriangle className="w-5 h-5 text-[rgb(var(--state-danger-fg))]" aria-hidden="true" />
          </div>
          <h3 id="account-action-title" className="text-lg font-semibold text-[rgb(var(--text-primary))]">{t(`usersAccess.dialog.${action}.title`)}</h3>
        </div>

        <p className="text-sm text-[rgb(var(--text-secondary))] mb-2">
          <strong>{personName(user)}</strong> · {user.email}
        </p>
        <p className="text-sm text-[rgb(var(--text-tertiary))] mb-6">{t(`usersAccess.dialog.${action}.body`)}</p>

        <div className="flex justify-end gap-3">
          <Button variant="outline" onClick={onClose} disabled={isPending}>{t('usersAccess.dialog.cancel')}</Button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={isPending}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-[rgb(var(--action-primary-fg))] rounded-lg transition-colors disabled:opacity-50 ${ACTION_COLOR[action]}`}
          >
            {isPending && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
            {t(`usersAccess.dialog.${action}.submit`)}
          </button>
        </div>
      </motion.div>
    </div>
  )
}
