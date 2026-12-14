/**
 * How many school days back Today checks for attendance not taken (#1628
 * R4B-4). An organization admin or the school's principal may change it; it
 * is the one configuration field a principal may write
 * (`CONFIG_FIELD_ADMIN_ONLY` answers anything else).
 */
import { useState } from 'react'
import { toast } from 'sonner'
import { showErrorToast } from '@/components/RequestIdRef'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from '@edforge/i18n'
import { localDigits } from '@edforge/date-utils'
import { Button, Field, Input, Modal, ModalFooter } from '@edforge/ui'
import { schoolConfigurationKey } from '@edforge/api-client/school-reads'
import { tenantService } from '@/services/tenant.service'
import { serverErrorMessage } from '@/lib/settings/server-errors'
import { BACKLOG_MAX, BACKLOG_MIN, backlogDaysValid } from '@/lib/settings/backlog'

export function BacklogPanel({ schoolId, days, onClose }: { schoolId: string; days: number; onClose: () => void }) {
  const { t, i18n } = useTranslation('settings')
  const qc = useQueryClient()
  const [value, setValue] = useState(String(days))
  const n = Number(value)
  const valid = backlogDaysValid(value)
  const save = useMutation({
    mutationFn: () => tenantService.updateSchoolConfiguration(schoolId, { attendanceBacklogDays: n } as never),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: schoolConfigurationKey(schoolId) })
      toast.success(t('schoolPages.backlog.saved', { count: n, n: localDigits(String(n), i18n.language === 'ne' ? 'ne' : 'en') }))
      onClose()
    },
    onError: (err: unknown) => showErrorToast(serverErrorMessage(err, t), err),
  })
  return (
    <Modal
      presentation="panel"
      open
      onClose={() => !save.isPending && onClose()}
      title={t('schoolPages.backlog.title')}
      description={t('schoolPages.backlog.sub')}
      size="sm"
    >
      <form
        id="backlog-form"
        onSubmit={(e) => {
          e.preventDefault()
          if (!valid) return
          if (n === days) return onClose()
          save.mutate()
        }}
      >
        <Field
          label={t('schoolPages.backlog.label')}
          optionalText={null}
          error={valid ? undefined : t('schoolPages.backlog.range', { min: BACKLOG_MIN, max: BACKLOG_MAX })}
          helperText={valid ? t('schoolPages.backlog.range', { min: BACKLOG_MIN, max: BACKLOG_MAX }) : undefined}
        >
          <Input type="number" inputMode="numeric" min={BACKLOG_MIN} max={BACKLOG_MAX} value={value} onChange={(e) => setValue(e.target.value)} />
        </Field>
      </form>
      <ModalFooter>
        <Button variant="outline" onClick={onClose} disabled={save.isPending}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" form="backlog-form" isLoading={save.isPending} disabled={!valid}>
          {t('common.save')}
        </Button>
      </ModalFooter>
    </Modal>
  )
}
