/**
 * A student's record (/academics/students/:studentId): the reads that decide
 * what the address shows, then the record itself (components/students/record)
 * and the dialogs its jobs open.
 */
import { useState } from 'react'
import type { LucideIcon } from 'lucide-react'
import { useNavigate, useParams, useSearch } from '@tanstack/react-router'
import { z } from 'zod'
import { BookOpen, DoorOpen, KeyRound, LogOut, Pencil, Printer, School, UserCheck, UserMinus, Users } from 'lucide-react'
import { useResourcePermissions } from '@edforge/abac'
import { useTranslation } from '@edforge/i18n'
import { ErrorState, NoAccess, RecordLoading } from '@edforge/ui'
import { useCurrentAcademicYear, useDeleteStudent, useStudentAtSchool, useStudentProfile, useStudentProfileActions } from '../../hooks'
import { canReEnroll, statusGroup } from '../../lib/school/students'
import type { RecordPageId } from '../../lib/school/record'
import { useActiveSchoolId } from '../../stores/app.store'
import { NotFound } from '../../components/common'
import { HistoricalRecordBanner } from '../../components/students/profile/HistoricalRecordBanner'
import { AddToSectionModal } from '../../components/students/profile/AddToSectionModal'
import { EditDemographicsModal } from '../../components/students/profile/EditDemographicsModal'
import { EnrollExistingStudentModal } from '../../components/enrollment/EnrollExistingStudentModal'
import { EditStudentModal } from '../../components/students/EditStudentModal'
import { GiveLoginDialog } from '../../components/students/GiveLoginDialog'
import { ReEnrollStudentDialog } from '../../components/school/students/ReEnrollDialog'
import { RemoveStudentDialog } from '../../components/school/students/RemoveStudentDialog'
import { NoShowDialog, TransferSchoolDialog, movingStudent } from '../../components/school/students/MoveStudentDialogs'
import { StudentRecord, type RecordAction } from '../../components/students/record/StudentRecord'
import { useStudentRecord } from '../../components/students/record/useStudentRecord'
import { usePrintReportCard } from '../../components/students/record/usePrintReportCard'
import type { StudentProfileWave1 } from '../../types/wave1'
import type { StudentProfileResponseDto } from '@aibrains/shared-types'

const studentIdSchema = z.string().uuid()

export function StudentProfilePage() {
  const { studentId } = useParams({ from: '/students/$studentId' })
  const schoolId = useActiveSchoolId()
  const { t } = useTranslation('academics')
  const isValidId = studentIdSchema.safeParse(studentId).success

  // A school the student left reads only who they were and their years there.
  const atSchool = useStudentAtSchool(studentId, schoolId, isValidId)
  const historical = atSchool.data && 'historical' in atSchool.data ? atSchool.data : null
  const { data: student, isLoading, isError, error, refetch } = useStudentProfile({ studentId, schoolId: schoolId || undefined, enabled: isValidId })

  if (!isValidId) return <NotFound type="student" />
  if (isLoading) return <RecordLoading name="" label={t('studentRecord.opening')} />
  if (isError && historical) {
    return (
      <div className="flex flex-col gap-4 px-6 py-6 phone:px-4">
        <h1 className="text-2xl font-bold tracking-tight text-text-primary">{historical.fullName}</h1>
        <HistoricalRecordBanner record={historical} />
      </div>
    )
  }
  if (isError) {
    const status = (error as { response?: { status?: number } } | null)?.response?.status
    if (status === 404) return <NotFound type="student" />
    if (status === 403) return <NoAccess title={t('noAccess.studentProfile')} who={t('noAccess.studentProfileWho')} />
    return (
      <div className="px-4 py-6 sm:px-6">
        <ErrorState size="page" title={t('error.recordFailed')} onRetry={() => void refetch()} />
      </div>
    )
  }
  if (!student || !schoolId) return <NotFound type="student" />
  return (
    <>
      {historical && <HistoricalRecordBanner record={historical} />}
      <Loaded student={student} schoolId={schoolId} />
    </>
  )
}

type Open = 'move-transfer' | 'move-no_show' | 'login' | 'reEnroll' | 'remove' | 'demographics' | null

function Loaded({ student, schoolId }: { student: StudentProfileResponseDto; schoolId: string }) {
  const { t } = useTranslation('academics')
  const navigate = useNavigate()
  const { tab } = useSearch({ from: '/students/$studentId' })
  const perms = useResourcePermissions('students')
  const canEdit = !!perms.edit
  const canDelete = !!perms.delete
  const canMove = !!useResourcePermissions('enrollment').edit
  const data = useStudentRecord(student, schoolId)
  const actions = useStudentProfileActions()
  const remove = useDeleteStudent()
  const [open, setOpen] = useState<Open>(null)
  const { data: currentYear } = useCurrentAcademicYear(schoolId, canEdit || canMove)
  const close = () => setOpen(null)

  const hasLogin = (student as StudentProfileWave1).hasLogin
  const yearOpen = !!currentYear?.yearId
  const leads = data.persona === 'admin' || data.persona === 'principal' || data.persona === 'vice-principal'
  // Only a leader prints from here; a family has no read of the exam the print needs.
  const printCard = usePrintReportCard(leads ? data.cards[data.cards.length - 1] : undefined, schoolId)
  const item = (label: string, icon: LucideIcon, onSelect: () => void, destructive?: boolean): RecordAction => ({ label, icon, onSelect, destructive })
  const more: RecordAction[] = [
    ...(canEdit ? [item(t('actions.editStudent'), Pencil, actions.openEdit)] : []),
    ...(canEdit && data.sees.demographics ? [item(t('studentRecord.editDemographics'), Users, () => setOpen('demographics'))] : []),
    ...(leads && printCard ? [item(t('studentRecord.printCard'), Printer, printCard)] : []),
    ...(canEdit && (student.classrooms ?? []).length === 0 ? [item(t('actions.addToSection'), BookOpen, actions.openAddToSection)] : []),
    ...(canEdit ? [item(t('actions.schoolEnrollment'), School, actions.openEnroll)] : []),
    ...(canEdit && hasLogin === false ? [item(t('school.students.login.action'), KeyRound, () => setOpen('login'))] : []),
    ...(canEdit && yearOpen && canReEnroll(student.status) ? [item(t('school.students.reEnroll.action'), UserCheck, () => setOpen('reEnroll'))] : []),
    ...(canMove && yearOpen && statusGroup(student.status) !== 'left'
      ? [item(t('school.students.leaving.action'), LogOut, () => void navigate({ to: '/students/$studentId/leave', params: { studentId: student.studentId } }), true)]
      : []),
    ...(canMove && yearOpen && statusGroup(student.status) !== 'left'
      ? (['transfer', 'no_show'] as const).map((kind) => item(t(`school.students.move.action.${kind}`), DoorOpen, () => setOpen(`move-${kind}`), true))
      : []),
    ...(canDelete ? [item(t('school.students.remove.action'), UserMinus, () => setOpen('remove'), true)] : []),
  ]

  return (
    <>
      <StudentRecord
        student={student}
        data={data}
        page={(tab as RecordPageId | undefined) ?? null}
        actions={more}
        canEdit={canEdit}
        onLeave={canMove && yearOpen && statusGroup(student.status) !== 'left' ? () => setOpen('move-transfer') : undefined}
      />
      {open === 'move-transfer' && <TransferSchoolDialog student={movingStudent(student)} schoolId={schoolId} onClose={close} />}
      {open === 'move-no_show' && <NoShowDialog student={movingStudent(student)} schoolId={schoolId} onClose={close} />}
      {canEdit && (
        <>
          <EnrollExistingStudentModal open={actions.enrollModalOpen} onClose={() => actions.setEnrollModalOpen(false)} student={student} />
          <EditStudentModal open={actions.editModalOpen} onClose={() => actions.setEditModalOpen(false)} student={student} />
          <AddToSectionModal open={actions.addToSectionModalOpen} onClose={() => actions.setAddToSectionModalOpen(false)} student={student} />
          {open === 'demographics' && <EditDemographicsModal student={student} onClose={close} />}
          {open === 'login' && (
            <GiveLoginDialog studentId={student.studentId} name={student.fullName} email={student.contactInfo?.email} schoolId={schoolId} t={t} onClose={close} />
          )}
          {open === 'reEnroll' && <ReEnrollStudentDialog student={student} schoolId={schoolId} onClose={close} onDone={close} />}
          {open === 'remove' && (
            <RemoveStudentDialog
              studentId={student.studentId}
              name={student.fullName ?? ''}
              schoolId={schoolId}
              busy={remove.isPending}
              onCancel={close}
              onConfirm={async () => {
                await remove.mutateAsync(student.studentId)
                close()
                void navigate({ to: '/students', search: {} as never })
              }}
            />
          )}
        </>
      )}
    </>
  )
}
