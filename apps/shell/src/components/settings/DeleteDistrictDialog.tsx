/**
 * Delete a district (Organization): says what happens to its schools, and
 * asks for the name when schools are still linked. A dialog on larger
 * screens, a sheet on phones.
 */
import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { showErrorToast } from '@/components/RequestIdRef'
import { useTranslation } from '@edforge/i18n'
import { Button, Input, Modal, ModalFooter } from '@edforge/ui'
import { edOrgKeys } from '@/hooks/useEducationOrgs'
import { deleteLocalEducationAgency } from '@/services/education-org.service'
import { serverErrorMessage } from '@/lib/settings/server-errors'
import type { SchoolGroup as Group } from '@/lib/settings/organization'

export function DeleteDistrictDialog({ group, onClose, labels }: { group: Group | null; onClose: () => void; labels: Record<string, string> }) {
  const { t } = useTranslation('settings')
  const queryClient = useQueryClient()
  const [typed, setTyped] = useState('')
  const close = () => {
    setTyped('')
    onClose()
  }
  const remove = useMutation({
    mutationFn: (id: string) => deleteLocalEducationAgency(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: edOrgKeys.hierarchy() })
      void queryClient.invalidateQueries({ queryKey: edOrgKeys.leas() })
      toast.success(t('organization.page.deleted', { name: group?.name }))
      close()
    },
    onError: (err: unknown) => showErrorToast(serverErrorMessage(err, t), err),
  })
  if (!group?.id) return null
  const linked = group.schools.length
  const mustType = linked > 0
  return (
    <Modal
      open
      onClose={close}
      title={t('organization.page.deleteTitle', { name: group.name })}
      description={linked > 0 ? t('organization.page.deleteLinked', { count: linked, local: t(labels.local) }) : t('organization.page.deleteEmpty')}
      size="sm"
      presentation="auto"
    >
      {mustType && (
        <label className="flex flex-col gap-1.5 text-sm">
          <span>{t('organization.page.typeName', { name: group.name })}</span>
          <Input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
        </label>
      )}
      <ModalFooter>
        <Button variant="outline" onClick={close} disabled={remove.isPending}>
          {t('common.cancel')}
        </Button>
        <Button variant="danger" isLoading={remove.isPending} disabled={mustType && typed !== group.name} onClick={() => remove.mutate(group.id!)}>
          {t('common.delete')}
        </Button>
      </ModalFooter>
    </Modal>
  )
}
