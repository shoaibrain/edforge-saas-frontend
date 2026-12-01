/**
 * "Pause or close this school" (SS16): only the status moves the server allows
 * (setup → active; active → suspended, inactive or closed; suspended or
 * inactive → active; closed is final), each confirmed, and Delete while the
 * school is still setting up (removed for good) — never once it has opened.
 * Organization admins only; the server refuses everyone else.
 */
import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { Button, Input, Modal, ModalFooter } from '@edforge/ui'
import type { SchoolStatus } from '@edforge/types'
import { allowedStatusMoves, deleteEffectOf, type DeleteEffect } from '@/lib/settings/school-status'
import { serverErrorMessage } from '@/lib/settings/server-errors'
import { tenantService } from '@/services/tenant.service'
import { edOrgKeys } from '@/hooks/useEducationOrgs'
import { SettingsCard, SettingsRow } from '@/components/settings/SettingsShared'

export function StatusDialog({ move, onClose, onConfirm, busy, name }: { move: SchoolStatus; onClose: () => void; onConfirm: () => void; busy: boolean; name: string }) {
  const { t } = useTranslation('settings')
  return (
    <Modal open onClose={onClose} title={t(`schoolProfile.moves.${move}.title`, { name })} description={t(`schoolProfile.moves.${move}.body`)} size="sm" presentation="auto">
      <ModalFooter>
        <Button variant="outline" onClick={onClose} disabled={busy}>
          {t('common.cancel')}
        </Button>
        <Button variant={move === 'active' ? 'primary' : 'danger'} isLoading={busy} onClick={onConfirm}>
          {t(`schoolProfile.moves.${move}.confirm`)}
        </Button>
      </ModalFooter>
    </Modal>
  )
}

export function DeleteDialog({ effect, name, onClose, onConfirm, busy }: { effect: DeleteEffect; name: string; onClose: () => void; onConfirm: () => void; busy: boolean }) {
  const { t } = useTranslation('settings')
  const [typed, setTyped] = useState('')
  return (
    <Modal open onClose={onClose} title={t('schoolProfile.delete.title', { name })} description={t(`schoolProfile.delete.${effect}`)} size="sm" presentation="auto">
      <label className="flex flex-col gap-1.5 text-sm">
        <span>{t('schoolProfile.delete.type', { name })}</span>
        <Input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
      </label>
      <ModalFooter>
        <Button variant="outline" onClick={onClose} disabled={busy}>
          {t('common.cancel')}
        </Button>
        <Button variant="danger" isLoading={busy} disabled={typed !== name} onClick={onConfirm}>
          {t(`schoolProfile.delete.confirm_${effect}`)}
        </Button>
      </ModalFooter>
    </Modal>
  )
}

export function useSchoolStatusMove(schoolId: string) {
  const { t } = useTranslation('settings')
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (status: SchoolStatus) => tenantService.transitionSchoolStatus(schoolId, status),
    onSuccess: (_, status) => {
      void queryClient.invalidateQueries({ queryKey: ['school', schoolId] })
      void queryClient.invalidateQueries({ queryKey: ['schools'] })
      void queryClient.invalidateQueries({ queryKey: edOrgKeys.hierarchy() })
      void queryClient.invalidateQueries({ queryKey: ['activationRequirements', schoolId] })
      toast.success(t(`schoolProfile.moves.${status}.done`))
    },
    onError: (err: unknown) => toast.error(serverErrorMessage(err, t)),
  })
}

/** The deletes and moves offered for a status: pausing and closing; opening a school in setup is the checklist's job. */
export function statusChoices(status: SchoolStatus) {
  const moves = allowedStatusMoves(status).filter((m) => !(status === 'setup' && m === 'active'))
  const canDelete = status === 'setup' && deleteEffectOf(status) === 'removed'
  return { moves, canDelete }
}

export function useDeleteSchool(schoolId: string) {
  const { t } = useTranslation('settings')
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => tenantService.deleteSchool(schoolId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['schools'] })
      void queryClient.invalidateQueries({ queryKey: edOrgKeys.hierarchy() })
      queryClient.removeQueries({ queryKey: ['school', schoolId] })
      toast.success(t('schoolProfile.delete.done'))
      void navigate({ to: '/settings/organization' })
    },
    onError: (err: unknown) => toast.error(serverErrorMessage(err, t)),
  })
}

export function SchoolStatusActions({ schoolId, name, status }: { schoolId: string; name: string; status: SchoolStatus }) {
  const { t } = useTranslation('settings')
  const [move, setMove] = useState<SchoolStatus | null>(null)
  const [deleting, setDeleting] = useState(false)
  const moveMutation = useSchoolStatusMove(schoolId)
  const deleteMutation = useDeleteSchool(schoolId)
  const { moves, canDelete } = statusChoices(status)
  if (moves.length === 0 && !canDelete) return null

  return (
    <SettingsCard title={t('schoolPages.overview.careful.title')} description={t('schoolPages.overview.careful.sub')}>
      <div>
        {moves.map((m) => (
          <SettingsRow
            key={m}
            title={t(`schoolProfile.moves.${m}.menu`)}
            description={t(`schoolProfile.moves.${m}.body`)}
            action={
              <Button variant="outline" size="sm" className={m === 'active' ? undefined : 'text-[rgb(var(--state-danger-fg))]'} onClick={() => setMove(m)}>
                {t(`schoolProfile.moves.${m}.menu`)}
              </Button>
            }
          />
        ))}
        {canDelete && (
          <SettingsRow
            title={t('schoolPages.overview.careful.delete')}
            description={t('schoolProfile.delete.removed')}
            action={
              <Button variant="outline" size="sm" className="text-[rgb(var(--state-danger-fg))]" onClick={() => setDeleting(true)}>
                {t('schoolPages.overview.careful.delete')}
              </Button>
            }
          />
        )}
      </div>
      {move && (
        <StatusDialog
          move={move}
          name={name}
          busy={moveMutation.isPending}
          onClose={() => setMove(null)}
          onConfirm={() => moveMutation.mutate(move, { onSuccess: () => setMove(null) })}
        />
      )}
      {deleting && <DeleteDialog effect="removed" name={name} busy={deleteMutation.isPending} onClose={() => setDeleting(false)} onConfirm={() => deleteMutation.mutate()} />}
    </SettingsCard>
  )
}
