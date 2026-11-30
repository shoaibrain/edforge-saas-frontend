import { useState } from 'react'
import { Pencil, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button, DateInput, Field, IconButton, Input, Modal, ModalFooter, Select } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import type { AcademicSessionResponseDto, TermDescriptor, UpdateAcademicSessionDto } from '@aibrains/shared-types'
import type { GradingPeriod } from '@/services/tenant.service'
import { useDeleteTerm, useUpdateTerm, type TermUpdate } from '@/hooks/useCalendar'
import { useWriteErrorToast } from '@/hooks/useWriteErrorToast'
import { ConfirmDeleteModal } from '../ConfirmDeleteModal'

const TERM_DESCRIPTORS: TermDescriptor[] = [
  'fall_semester',
  'spring_semester',
  'year_round',
  'summer',
  'first_quarter',
  'second_quarter',
  'third_quarter',
  'fourth_quarter',
]

/** The backend caps a grading period's name at 50 characters, a term's at 100. */
const GRADING_PERIOD_NAME_MAX = 50

interface TermActionsProps {
  schoolId: string
  yearId: string
  session: AcademicSessionResponseDto
  gradingPeriod: GradingPeriod | null
  calendarSystem: string
  canEdit: boolean
  canDelete: boolean
}

export function TermActions({ schoolId, yearId, session, gradingPeriod, calendarSystem, canEdit, canDelete }: TermActionsProps) {
  const { t } = useTranslation('settings')
  const onWriteError = useWriteErrorToast()
  const updateTerm = useUpdateTerm(schoolId, yearId)
  const deleteTerm = useDeleteTerm(schoolId, yearId)
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const save = (update: Omit<TermUpdate, 'sessionId'>) => {
    if (Object.keys(update.session).length === 0 && Object.keys(update.gradingPeriod ?? {}).length === 0) {
      setEditing(false)
      return
    }
    updateTerm.mutate(
      { sessionId: session.academicSessionId, ...update },
      {
        onSuccess: () => {
          toast.success(t('academicSetup.terms.saved'))
          setEditing(false)
        },
        onError: onWriteError,
      },
    )
  }

  const remove = () => {
    deleteTerm.mutate(
      { sessionId: session.academicSessionId, gradingPeriodId: gradingPeriod?.id },
      {
        onSuccess: () => {
          toast.success(t('academicSetup.terms.deleted'))
          setDeleting(false)
        },
        onError: onWriteError,
      },
    )
  }

  return (
    <>
      {canEdit && (
        <IconButton
          icon={Pencil}
          signature="edit"
          iconSize={12}
          className="h-6 w-6"
          label={t('academicSetup.terms.edit', { name: session.sessionName })}
          onClick={() => setEditing(true)}
        />
      )}
      {canDelete && (
        <IconButton
          icon={Trash2}
          signature="remove"
          iconSize={12}
          className="h-6 w-6"
          label={t('academicSetup.terms.delete', { name: session.sessionName })}
          onClick={() => setDeleting(true)}
        />
      )}
      {editing && (
        <TermEditModal
          session={session}
          gradingPeriod={gradingPeriod}
          calendarSystem={calendarSystem}
          isPending={updateTerm.isPending}
          onClose={() => setEditing(false)}
          onSave={save}
        />
      )}
      <ConfirmDeleteModal
        open={deleting}
        title={t('academicSetup.terms.deleteTitle')}
        message={t('academicSetup.terms.confirmDelete', { name: session.sessionName })}
        isPending={deleteTerm.isPending}
        onCancel={() => setDeleting(false)}
        onConfirm={remove}
      />
    </>
  )
}

function TermEditModal({ session, gradingPeriod, calendarSystem, isPending, onClose, onSave }: {
  session: AcademicSessionResponseDto
  gradingPeriod: GradingPeriod | null
  calendarSystem: string
  isPending: boolean
  onClose: () => void
  onSave: (update: Omit<TermUpdate, 'sessionId'>) => void
}) {
  const { t } = useTranslation('settings')
  const [name, setName] = useState(session.sessionName)
  const [descriptor, setDescriptor] = useState<TermDescriptor>(session.termDescriptor)
  const [beginDate, setBeginDate] = useState(session.beginDate.slice(0, 10))
  const [endDate, setEndDate] = useState(session.endDate.slice(0, 10))

  const datesValid = !!beginDate && !!endDate && endDate > beginDate
  const nameMax = gradingPeriod ? GRADING_PERIOD_NAME_MAX : 100

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = name.trim()
    const changes: UpdateAcademicSessionDto = {}
    if (trimmed !== session.sessionName) changes.sessionName = trimmed
    if (descriptor !== session.termDescriptor) changes.termDescriptor = descriptor
    if (beginDate !== session.beginDate.slice(0, 10)) changes.beginDate = beginDate
    if (endDate !== session.endDate.slice(0, 10)) changes.endDate = endDate
    const periodChanges: TermUpdate['gradingPeriod'] = {}
    if (gradingPeriod) {
      if (trimmed !== gradingPeriod.name) periodChanges.name = trimmed
      if (beginDate !== gradingPeriod.startDate) periodChanges.startDate = beginDate
      if (endDate !== gradingPeriod.endDate) periodChanges.endDate = endDate
    }
    onSave({ session: changes, gradingPeriodId: gradingPeriod?.id, gradingPeriod: periodChanges })
  }

  return (
    <Modal open onClose={onClose} title={t('academicSetup.terms.editTitle')} description={gradingPeriod ? t('academicSetup.terms.editPairedHint') : undefined}>
      <form onSubmit={submit} className="space-y-4">
        <Field label={t('academicSetup.fields.sessionName')} required>
          <Input value={name} onChange={e => setName(e.target.value)} minLength={2} maxLength={nameMax} />
        </Field>
        <Select
          label={t('academicSetup.fields.termDescriptor')}
          value={descriptor}
          onChange={v => { if (v) setDescriptor(v as TermDescriptor) }}
          options={TERM_DESCRIPTORS.map(value => ({ value, label: t(`academicSetup.termDescriptors.${value}`) }))}
        />
        <div className="grid grid-cols-2 phone:grid-cols-1 gap-3">
          <DateInput label={t('academicSetup.fields.beginDate')} value={beginDate} onChange={setBeginDate} calendarSystem={calendarSystem} className="w-full" />
          <DateInput
            label={t('academicSetup.fields.endDate')}
            value={endDate}
            onChange={setEndDate}
            calendarSystem={calendarSystem}
            className="w-full"
            error={beginDate && endDate && !datesValid ? t('academicSetup.terms.endAfterBegin') : undefined}
          />
        </div>
        <ModalFooter>
          <Button type="button" variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="submit" isLoading={isPending} disabled={name.trim().length < 2 || !datesValid}>{t('common.saveChanges')}</Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}
