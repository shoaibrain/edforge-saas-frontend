/**
 * "Pause or close this school" (SS16): only the status moves the server allows
 * (setup → active; active → suspended, inactive or closed; suspended or
 * inactive → active; closed is final), each confirmed, and Delete while the
 * school is still setting up (removed for good) — never once it has opened.
 * Organization admins only; the server refuses everyone else.
 */
import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { showErrorToast } from '@/components/RequestIdRef'
import { useTranslation } from '@edforge/i18n'
import { Button, InlineAlert, Input, Modal, ModalFooter } from '@edforge/ui'
import { localDigits } from '@edforge/date-utils'
import type { SchoolStatus } from '@edforge/types'
import { allowedStatusMoves, deleteEffectOf, moveCopyKey, type DeleteEffect } from '@/lib/settings/school-status'
import { serverErrorMessage } from '@/lib/settings/server-errors'
import { tenantService } from '@/services/tenant.service'
import { edOrgKeys } from '@/hooks/useEducationOrgs'
import { SettingsCard, SettingsRow } from '@/components/settings/SettingsShared'

export function StatusDialog({
  move,
  from,
  onClose,
  onConfirm,
  busy,
  name,
}: {
  move: SchoolStatus
  /** The school's status now: restoring an archived school reads as Restore. */
  from?: SchoolStatus
  onClose: () => void
  onConfirm: () => void
  busy: boolean
  name: string
}) {
  const { t } = useTranslation('settings')
  const key = from ? moveCopyKey(from, move) : move
  return (
    <Modal open onClose={onClose} title={t(`schoolProfile.moves.${key}.title`, { name })} description={t(`schoolProfile.moves.${key}.body`)} size="sm" presentation="auto">
      <ModalFooter>
        <Button variant="outline" onClick={onClose} disabled={busy}>
          {t('common.cancel')}
        </Button>
        <Button variant={move === 'active' ? 'primary' : 'danger'} isLoading={busy} onClick={onConfirm}>
          {t(`schoolProfile.moves.${key}.confirm`)}
        </Button>
      </ModalFooter>
    </Modal>
  )
}

const COUNT_KEYS = ['identity', 'roleAssignments', 'academics', 'finance', 's3Objects'] as const

/**
 * Deleting a school still setting up (#1628 R4B-8): the server's dry run says
 * what would be removed, and the delete is offered only once those counts are
 * shown. A failed dry run offers no delete.
 */
export function DeleteDialog({ schoolId, effect, name, onClose, onConfirm, busy }: { schoolId: string; effect: DeleteEffect; name: string; onClose: () => void; onConfirm: () => void; busy: boolean }) {
  const { t, i18n } = useTranslation('settings')
  const [typed, setTyped] = useState('')
  const preview = useQuery({
    queryKey: ['school-delete-preview', schoolId],
    queryFn: () => tenantService.previewSchoolDelete(schoolId),
    enabled: effect === 'removed',
    retry: false,
    staleTime: 0,
    gcTime: 0,
  })
  const counts = preview.data?.counts
  const ready = effect !== 'removed' || !!counts
  const digits = (n: number) => localDigits(String(n), i18n.language === 'ne' ? 'ne' : 'en')
  return (
    <Modal open onClose={onClose} title={t('schoolProfile.delete.title', { name })} description={t(`schoolProfile.delete.${effect}`)} size="sm" presentation="auto">
      {effect === 'removed' && (
        <div className="mb-3 text-sm">
          {preview.isError ? (
            <InlineAlert variant="danger">{t('schoolProfile.delete.counts.failed')}</InlineAlert>
          ) : !counts ? (
            <p className="m-0 text-[rgb(var(--text-secondary))]">{t('schoolProfile.delete.counts.checking')}</p>
          ) : (
            <>
              <p className="m-0 mb-1.5 font-semibold">{t('schoolProfile.delete.counts.title')}</p>
              <dl className="m-0 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1">
                {COUNT_KEYS.map((k) => (
                  <div key={k} className="contents">
                    <dt className="text-[rgb(var(--text-secondary))]">{t(`schoolProfile.delete.counts.${k}`)}</dt>
                    <dd className="m-0 text-right tabular-nums">{digits(counts[k])}</dd>
                  </div>
                ))}
              </dl>
            </>
          )}
        </div>
      )}
      <label className="flex flex-col gap-1.5 text-sm">
        <span>{t('schoolProfile.delete.type', { name })}</span>
        <Input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" disabled={!ready} />
      </label>
      <ModalFooter>
        <Button variant="outline" onClick={onClose} disabled={busy}>
          {t('common.cancel')}
        </Button>
        <Button variant="danger" isLoading={busy} disabled={!ready || typed !== name} onClick={onConfirm}>
          {t(`schoolProfile.delete.confirm_${effect}`)}
        </Button>
      </ModalFooter>
    </Modal>
  )
}

export function useSchoolStatusMove(schoolId: string, from?: SchoolStatus) {
  const { t } = useTranslation('settings')
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (status: SchoolStatus) => tenantService.transitionSchoolStatus(schoolId, status),
    onSuccess: (_, status) => {
      void queryClient.invalidateQueries({ queryKey: ['school', schoolId] })
      void queryClient.invalidateQueries({ queryKey: ['schools'] })
      void queryClient.invalidateQueries({ queryKey: edOrgKeys.hierarchy() })
      void queryClient.invalidateQueries({ queryKey: ['activationRequirements', schoolId] })
      toast.success(t(`schoolProfile.moves.${from ? moveCopyKey(from, status) : status}.done`))
    },
    onError: (err: unknown) => showErrorToast(serverErrorMessage(err, t), err),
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
    // Only after the dry run's counts were shown (DeleteDialog).
    mutationFn: () => tenantService.purgeSchool(schoolId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['schools'] })
      void queryClient.invalidateQueries({ queryKey: edOrgKeys.hierarchy() })
      queryClient.removeQueries({ queryKey: ['school', schoolId] })
      toast.success(t('schoolProfile.delete.done'))
      void navigate({ to: '/settings/organization' })
    },
    onError: (err: unknown) => showErrorToast(serverErrorMessage(err, t), err),
  })
}

export function SchoolStatusActions({ schoolId, name, status }: { schoolId: string; name: string; status: SchoolStatus }) {
  const { t } = useTranslation('settings')
  const [move, setMove] = useState<SchoolStatus | null>(null)
  const [deleting, setDeleting] = useState(false)
  const moveMutation = useSchoolStatusMove(schoolId, status)
  const deleteMutation = useDeleteSchool(schoolId)
  const { moves, canDelete } = statusChoices(status)
  if (moves.length === 0 && !canDelete) return null

  return (
    <SettingsCard title={t('schoolPages.overview.careful.title')} description={t('schoolPages.overview.careful.sub')}>
      <div>
        {moves.map((m) => (
          <SettingsRow
            key={m}
            title={t(`schoolProfile.moves.${moveCopyKey(status, m)}.menu`)}
            description={t(`schoolProfile.moves.${moveCopyKey(status, m)}.body`)}
            action={
              <Button variant="outline" size="sm" className={m === 'active' ? undefined : 'text-[rgb(var(--state-danger-fg))]'} onClick={() => setMove(m)}>
                {t(`schoolProfile.moves.${moveCopyKey(status, m)}.menu`)}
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
          from={status}
          name={name}
          busy={moveMutation.isPending}
          onClose={() => setMove(null)}
          onConfirm={() => moveMutation.mutate(move, { onSuccess: () => setMove(null) })}
        />
      )}
      {deleting && <DeleteDialog schoolId={schoolId} effect="removed" name={name} busy={deleteMutation.isPending} onClose={() => setDeleting(false)} onConfirm={() => deleteMutation.mutate()} />}
    </SettingsCard>
  )
}
