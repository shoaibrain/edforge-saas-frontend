/**
 * "Choose a homeroom teacher": the server has no homeroom record of its own.
 * A class's homeroom teacher is the teacher of record of its daily-register
 * classroom (`classTeachers`, as `gradeSections`). So the choice is saved
 * there, and a class with no register classroom gets one the way "add a
 * class" picks it: the chosen teacher's own classroom, else the first.
 */
import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { readApiError } from '@edforge/api-client/errors'
import { AskDialog, NativeSelect } from '@edforge/ui'
import { sectionKeys } from '../../../hooks/useSections'
import { ENDED_EMPLOYMENT, flattenStaffData, getStaffDisplayName, useSchoolStaff } from '../../../hooks/useStaff'
import { useAcademicsI18n } from '../../../lib/i18n'
import type { ClassroomRow } from '../../../lib/grade-sections'
import { getSection, updateSection } from '../../../services/academics.service'

export interface ChooseTeacherDialogProps {
  className: string
  /** The class's classrooms. */
  classrooms: readonly ClassroomRow[]
  schoolId: string
  onDone: () => void
  onClose: () => void
}

export function ChooseTeacherDialog({ className, classrooms, schoolId, onDone, onClose }: ChooseTeacherDialogProps) {
  const { t } = useAcademicsI18n()
  const client = useQueryClient()
  const staff = useSchoolStaff(schoolId, true)
  const [teacherId, setTeacherId] = useState('')
  const [unpicked, setUnpicked] = useState(false)

  const teachers = flattenStaffData(staff.data)
    .filter((s) => !s.employmentStatus || !ENDED_EMPLOYMENT.has(s.employmentStatus))
    .map((s) => ({ value: s.staffId, label: getStaffDisplayName(s) }))
    .sort((a, b) => a.label.localeCompare(b.label))
  const teacher = teachers.find((o) => o.value === teacherId)

  const ordered = [...classrooms].sort((a, b) => a.title.localeCompare(b.title, undefined, { numeric: true }))
  const register = ordered.find((r) => r.register)
  const target = register ?? ordered.find((r) => teacherId && r.teacherId === teacherId) ?? ordered[0]
  // Making a classroom the register can also hand its subject to this teacher: say so first.
  const takesOver = !register && teacher && target && target.teacherId !== teacher.value

  const write = useMutation({
    mutationFn: async () => {
      const current = await getSection(target!.id, schoolId)
      await updateSection(target!.id, schoolId, {
        primaryTeacherId: teacherId,
        ...(!register && { keepsDailyRegister: true }),
        ...(typeof current.version === 'number' && { expectedVersion: current.version }),
      })
    },
    onSuccess: () => {
      toast.success(t('classes.choose.done', { teacher: teacher?.label ?? '', class: className }))
      onDone()
    },
    onSettled: () => client.invalidateQueries({ queryKey: sectionKeys.all }),
  })

  const error = staff.isError
    ? t('classes.choose.noStaff')
    : write.error
      ? readApiError(write.error).message
      : unpicked && !teacher
        ? t('classes.choose.pickFirst')
        : undefined

  return (
    <AskDialog
      open
      title={t('classes.choose.title', { class: className })}
      body={t('classes.choose.body')}
      error={error}
      confirmLabel={t('classes.choose.save')}
      busy={write.isPending || staff.isLoading}
      onConfirm={() => (teacher && target ? write.mutate() : setUnpicked(true))}
      onCancel={onClose}
    >
      <NativeSelect
        label={t('classes.add.teacher.label')}
        optionalText={null}
        options={teachers}
        value={teacherId || null}
        placeholder={t('classes.choose.pick')}
        emptyMessage={t('classes.choose.noOne')}
        onChange={(v) => {
          setTeacherId(v ?? '')
          write.reset()
        }}
      />
      {takesOver && (
        <p role="status" className="m-0 text-phone-footnote leading-4.5 text-text-primary">
          {t('classes.choose.alsoTeaches', { teacher: teacher.label, subject: target.subject || target.title })}
          {target.teacher && <> {t('classes.choose.insteadOf', { current: target.teacher })}</>}
        </p>
      )}
    </AskDialog>
  )
}
