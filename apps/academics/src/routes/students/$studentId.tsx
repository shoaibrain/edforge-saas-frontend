/**
 * The student record (/students/$studentId, AC-04): one student, everything
 * the school knows, shown only to the roles that need each part. Four tabs:
 * Overview (the Term strip beside the marks against the class), Attendance,
 * Results and Family and health. Edit, documents, demographics, enrollment,
 * transfer, re-enroll and remove sit in the actions menu.
 */
import { useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { useNavigate, useParams, useSearch } from '@tanstack/react-router'
import { ChevronLeft, Pencil, Phone, UserRound } from 'lucide-react'
import { z } from 'zod'
import { ABACContext, usePermission, useResourcePermissions } from '@edforge/abac'
import { readApiError } from '@edforge/api-client/errors'
import { useSchoolDate } from '@edforge/date-utils'
import { Avatar, Button, MoreMenu, NoAccess, Skeleton, Tabs, cn, focusRing, useIsPhone, useOnlineStatus, type MoreMenuItem } from '@edforge/ui'
import type { StudentProfileResponseDto } from '@aibrains/shared-types'
import { useCurrentAcademicYear, useDeleteStudent, useStudentAtSchool, useStudentProfile, useStudentProfileActions } from '../../hooks'
import { useYearExams } from '../../hooks/useExams'
import { useStudentSchoolAssociations } from '../../hooks/useStudentHistory'
import { useAcademicsI18n } from '../../lib/i18n'
import { canReEnroll, noGuardianPhone, statusGroup } from '../../lib/school/students'
import { recordPersona, recordSees } from '../../lib/school/studentRecord'
import { useActiveSchoolId } from '../../stores/app.store'
import { AcademicsPage } from '../../components/common'
import { gradeName } from '../../components/school/curriculum/labels'
import { RECORD_TABS, type RecordTab } from '../../lib/school/student-record-search'
import { OfflineLine } from '../../components/school/students/StudentsStates'
import { EnrollExistingStudentModal } from '../../components/enrollment/EnrollExistingStudentModal'
import { EditStudentModal } from '../../components/students/EditStudentModal'
import { AddToSectionModal } from '../../components/students/profile/AddToSectionModal'
import { AddGuardianModal } from '../../components/students/profile/AddGuardianModal'
import { EditGuardianModal } from '../../components/students/profile/EditGuardianModal'
import { HistoricalRecordBanner } from '../../components/students/profile/HistoricalRecordBanner'
import { GiveLoginDialog } from '../../components/students/GiveLoginDialog'
import { ReEnrollStudentDialog } from '../../components/school/students/ReEnrollDialog'
import { RemoveStudentDialog } from '../../components/school/students/RemoveStudentDialog'
import { NoShowDialog, TransferSchoolDialog, movingStudent } from '../../components/school/students/MoveStudentDialogs'
import { OverviewPane, type ReviewReason } from '../../components/students/record/OverviewPane'
import { AttendancePane } from '../../components/students/record/AttendancePane'
import { ResultsPane } from '../../components/students/record/ResultsPane'
import { FamilyPane } from '../../components/students/record/FamilyPane'
import { DocumentsSheet } from '../../components/students/record/DocumentsSheet'
import { DemographicsSheet } from '../../components/students/record/DemographicsSheet'
import { usePublishedCards } from '../../components/students/record/results'
import { useRecordClass } from '../../components/students/record/useRecordClass'
import { useStudentTerm } from '../../components/students/record/useStudentTerm'
import type { StudentProfileWave1 } from '../../types/wave1'


const isUuid = (id: string) => z.string().uuid().safeParse(id).success

export function StudentProfilePage() {
  const { studentId } = useParams({ from: '/students/$studentId' })
  const { tab, card } = useSearch({ from: '/students/$studentId' })
  const schoolId = useActiveSchoolId() || ''
  const navigate = useNavigate()
  const { t } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`studentRecord.${key}`, o)
  const online = useOnlineStatus()
  const valid = isUuid(studentId)

  const atSchool = useStudentAtSchool(studentId, schoolId, valid)
  const historical = atSchool.data && 'historical' in atSchool.data ? atSchool.data : null
  const profile = useStudentProfile({ studentId, schoolId: schoolId || undefined, enabled: valid })
  const name = profile.data?.fullName ?? atSchool.data?.fullName ?? null
  const first = profile.data?.firstName ?? (atSchool.data && 'firstName' in atSchool.data ? atSchool.data.firstName : null) ?? name?.split(' ')[0] ?? null
  const back = { label: k('back'), onPress: () => void navigate({ to: '/students', search: {} as never }) }
  const status = profile.isError ? readApiError(profile.error).status : undefined

  if (!valid || (profile.isError && status === 404 && !historical)) {
    return (
      <AcademicsPage kind="pushed" back={back} title={k('gone.title')} titleHidden>
        <Gone onBack={back.onPress} />
      </AcademicsPage>
    )
  }
  if (profile.isError && historical) {
    return (
      <AcademicsPage kind="pushed" back={back} title={historical.fullName}>
        <HistoricalRecordBanner record={historical} />
      </AcademicsPage>
    )
  }
  if (profile.isError && status === 403) {
    return (
      <AcademicsPage kind="pushed" back={back} title={name ?? k('denied.title')} titleHidden>
        <NoAccess level={2} title={k('denied.title')} who={k('denied.body')} back={{ label: back.label, href: '/academics/students', onClick: back.onPress }} />
      </AcademicsPage>
    )
  }
  if (profile.isError) {
    return (
      <AcademicsPage
        kind="pushed"
        back={back}
        title={name ?? k('errorAny')}
        titleHidden
        state="error"
        errorTitle={first ? k('error', { name: first }) : k('errorAny')}
        onRetry={() => void profile.refetch()}
      >
        {null}
      </AcademicsPage>
    )
  }
  if (!profile.data) {
    return (
      <AcademicsPage kind="pushed" back={back} title={name ?? k('loadingAny')} titleHidden>
        <div aria-busy="true">
          <Identity name={name} studentId={studentId} line={<span role="status">{first ? k('loading', { name: first }) : k('loadingAny')}</span>} />
          <Skeleton className="mb-6 h-9 w-full max-w-md rounded-xl" />
          <div className="flex flex-col gap-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-15 w-full rounded-xl" />
            ))}
          </div>
        </div>
      </AcademicsPage>
    )
  }
  return (
    <Record
      student={profile.data}
      schoolId={schoolId}
      tab={tab ?? 'overview'}
      cardId={card}
      offline={!online}
      back={back}
      historical={historical}
      onTab={(next) => void navigate({ to: '/students/$studentId', params: { studentId }, search: { tab: next === 'overview' ? undefined : next }, replace: true })}
      onCard={(next) => void navigate({ to: '/students/$studentId', params: { studentId }, search: { tab: 'results', card: next }, replace: true })}
    />
  )
}

function Gone({ onBack }: { onBack: () => void }) {
  const { t } = useAcademicsI18n()
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-2 px-6 py-10 text-center">
      <span aria-hidden="true" className="grid h-14 w-14 place-items-center rounded-full bg-background-tertiary text-text-secondary">
        <UserRound className="h-6 w-6" />
      </span>
      <h2 className="m-0 mt-1 text-lg font-semibold text-text-primary">{t('studentRecord.gone.title')}</h2>
      <p className="m-0 text-sm text-text-secondary">{t('studentRecord.gone.body')}</p>
      <button type="button" onClick={onBack} className={cn('mt-2 inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-tint-ink hover:bg-tint-soft', focusRing)}>
        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        {t('studentRecord.gone.back')}
      </button>
    </div>
  )
}

function Identity({ name, studentId, line, actions }: { name: string | null; studentId: string; line: ReactNode; actions?: ReactNode }) {
  const phone = useIsPhone()
  return (
    <div className={cn('mb-5 flex gap-4', phone ? 'flex-col items-center text-center' : 'items-center')}>
      <Avatar decorative name={name ?? undefined} personId={studentId} personKind="student" className={cn('flex-none text-lg', phone ? 'h-16 w-16' : 'h-12 w-12')} />
      <div className="min-w-0 flex-1">
        {name && (
          <p aria-hidden="true" className={cn('m-0', phone ? 'ef-ltitle' : 'text-2xl font-semibold leading-8 text-text-primary')}>
            {name}
          </p>
        )}
        <p className="m-0 mt-0.5 text-sm leading-5 text-text-secondary">{line}</p>
      </div>
      {actions && <div className="flex flex-none items-center gap-2">{actions}</div>}
    </div>
  )
}

interface RecordProps {
  student: StudentProfileResponseDto
  schoolId: string
  tab: RecordTab
  cardId?: string
  offline: boolean
  back: { label: string; onPress: () => void }
  historical: Parameters<typeof HistoricalRecordBanner>[0]['record'] | null
  onTab: (tab: RecordTab) => void
  onCard: (cardId: string) => void
}

function Record({ student, schoolId, tab, cardId, offline, back, historical, onTab, onCard }: RecordProps) {
  const { t } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`studentRecord.${key}`, o)
  const phone = useIsPhone()
  const navigate = useNavigate()
  const { today } = useSchoolDate()
  const user = useContext(ABACContext)?.user
  const sees = recordSees(recordPersona(user, schoolId))
  const perms = useResourcePermissions('students')
  const canEdit = !!perms.edit
  const canDelete = !!perms.delete
  const canMove = !!useResourcePermissions('enrollment').edit
  const canBill = !!usePermission('view', 'billing', schoolId)
  const actions = useStudentProfileActions()
  const remove = useDeleteStudent()
  const [givingLogin, setGivingLogin] = useState(false)
  const [reEnrolling, setReEnrolling] = useState(false)
  const [moving, setMoving] = useState<'transfer' | 'no_show' | null>(null)
  const [removing, setRemoving] = useState(false)
  const [sheet, setSheet] = useState<'documents' | 'demographics' | null>(null)

  const current = useCurrentAcademicYear(schoolId, !!schoolId)
  const yearId = student.currentEnrollment?.academicYearId || current.data?.yearId || ''
  const term = useStudentTerm(student.studentId, schoolId, yearId)
  const klass = useRecordClass(student, schoolId)
  const published = usePublishedCards(sees.marks ? student.currentEnrollment?.enrollmentId : undefined)
  const exams = useYearExams(schoolId, yearId, !!yearId)
  const associations = useStudentSchoolAssociations(sees.history ? student.studentId : '', schoolId)

  const grade = student.currentEnrollment?.gradeLevel || student.currentGradeLevel
  const examName = useCallback((id: string) => exams.data?.items.find((e) => e.examId === id)?.examName ?? t('studentRecord.results.exam'), [exams.data, t])
  const upcoming = useMemo(
    () =>
      (exams.data?.items ?? [])
        .filter((e) => (e.status === 'scheduled' || e.status === 'in_progress') && e.endDate.slice(0, 10) >= today && (!e.gradeLevels?.length || e.gradeLevels.includes(grade)))
        .sort((a, b) => a.startDate.localeCompare(b.startDate))
        .slice(0, 2),
    [exams.data, today, grade],
  )
  const history = useMemo(() => [...(associations.data ?? [])].sort((a, b) => b.entryDate.localeCompare(a.entryDate)), [associations.data])
  const latest = published.cards.at(-1) ?? null

  const active = statusGroup(student.status) === 'active'
  const review: ReviewReason[] = []
  if (active && !(student.classrooms ?? []).length) review.push('no_classroom')
  if (active && noGuardianPhone(student) === true) review.push('no_phone')
  const firstGuardian = student.guardians?.[0]
  const reviewAction = !canEdit
    ? undefined
    : review[0] === 'no_classroom'
      ? { label: k('review.addClass'), onPress: actions.openAddToSection }
      : review[0] === 'no_phone'
        ? { label: k('review.addPhone'), onPress: firstGuardian?.guardianId ? () => actions.openEditGuardian(firstGuardian.guardianId!) : actions.openAddGuardian }
        : undefined

  const p = student as StudentProfileWave1
  const more: MoreMenuItem[] = [
    ...(canEdit && phone ? [{ label: k('actions.edit'), onSelect: actions.openEdit }] : []),
    ...(sees.history && schoolId ? [{ label: k('actions.documents'), onSelect: () => setSheet('documents') }] : []),
    ...(canEdit && schoolId ? [{ label: k('actions.demographics'), onSelect: () => setSheet('demographics') }] : []),
    ...(canEdit && !(student.classrooms ?? []).length ? [{ label: k('actions.addClass'), onSelect: actions.openAddToSection }] : []),
    ...(canEdit ? [{ label: k('actions.addGuardian'), onSelect: actions.openAddGuardian }] : []),
    ...(canEdit ? [{ label: k('actions.enrollment'), onSelect: actions.openEnroll }] : []),
    ...(canEdit && schoolId && p.hasLogin === false ? [{ label: t('school.students.login.action'), onSelect: () => setGivingLogin(true) }] : []),
    ...(canEdit && schoolId && current.data?.yearId && canReEnroll(student.status) ? [{ label: t('school.students.reEnroll.action'), onSelect: () => setReEnrolling(true) }] : []),
    ...(canMove && schoolId && current.data?.yearId && statusGroup(student.status) !== 'left'
      ? (['transfer', 'no_show'] as const).map((kind) => ({ label: t(`school.students.move.action.${kind}`), onSelect: () => setMoving(kind), danger: true }))
      : []),
    ...(canDelete ? [{ label: t('school.students.remove.action'), onSelect: () => setRemoving(true), danger: true }] : []),
  ]
  const menu = more.length ? <MoreMenu label={k('actions.more')} items={more} /> : undefined
  const callable = sees.family ? (student.guardians ?? []).find((g) => g.isPrimary && g.phone) ?? (student.guardians ?? []).find((g) => !!g.phone) : undefined
  const call = callable?.phone
    ? { label: k('actions.call'), icon: Phone, onPress: () => window.location.assign(`tel:${callable.phone!.replace(/[^\d+]/g, '')}`) }
    : undefined

  const tabs = RECORD_TABS.filter((id) => id !== 'results' || sees.marks)
  const shown: RecordTab = tabs.includes(tab) ? tab : 'overview'
  const line = [klass.sectionId || grade ? (klass.sectionId ? klass.name : gradeName(grade, t)) : '', student.studentNumber ?? '', sees.classTeacher && klass.teacher ? k('classTeacher', { name: klass.teacher }) : '']
    .filter(Boolean)
    .join(' · ')
  const classHref = klass.sectionId ? `/academics/classrooms/${klass.sectionId}` : null

  return (
    <AcademicsPage kind="pushed" back={back} title={student.fullName} titleHidden action={phone ? call : undefined} menu={phone ? menu : undefined} wide>
      {offline && (
        <div className="mb-4">
          <OfflineLine>{k('offline')}</OfflineLine>
        </div>
      )}
      <Identity
        name={student.fullName}
        studentId={student.studentId}
        line={line}
        actions={
          phone ? undefined : (
            <>
              {canEdit && (
                <Button variant="secondary" className="min-h-9 rounded-full px-3.5" onClick={actions.openEdit}>
                  <Pencil className="h-4 w-4" aria-hidden="true" />
                  {k('actions.edit')}
                </Button>
              )}
              {menu}
            </>
          )
        }
      />
      {historical && (
        <div className="mb-5">
          <HistoricalRecordBanner record={historical} />
        </div>
      )}
      <div className={cn(phone ? '-mx-4 mb-5 overflow-x-auto px-4 no-scrollbar' : 'mb-6')}>
        <Tabs
          variant="segmented"
          aria-label={k('tabs.label')}
          value={shown}
          onChange={(v) => onTab(v as RecordTab)}
          className="w-max"
          tabs={tabs.map((id) => ({ id, label: id === 'family' && phone ? k('tabs.familyShort') : k(`tabs.${id}`) }))}
        />
      </div>
      <div role="tabpanel" aria-label={k(`tabs.${shown}`)}>
        {shown === 'overview' && (
          <OverviewPane
            student={student}
            sees={sees}
            term={term}
            klass={klass}
            card={sees.marks ? latest : null}
            examName={examName}
            upcoming={upcoming}
            history={history}
            published={published.cards}
            review={review}
            reviewAction={reviewAction}
            canBill={canBill}
            yearStart={current.data?.startDate}
            classHref={classHref}
            onOpenClass={klass.sectionId ? () => void navigate({ to: '/classrooms/$sectionId', params: { sectionId: klass.sectionId! } } as never) : undefined}
          />
        )}
        {shown === 'attendance' && <AttendancePane term={term} />}
        {shown === 'results' && (
          <ResultsPane cards={published.cards} loading={published.isLoading} error={published.isError} cardId={cardId} onPick={onCard} examName={examName} klass={klass} gradeLabel={gradeName(grade, t)} />
        )}
        {shown === 'family' && <FamilyPane student={student} sees={sees} />}
      </div>

      {moving === 'transfer' && schoolId && <TransferSchoolDialog student={movingStudent(student)} schoolId={schoolId} onClose={() => setMoving(null)} />}
      {moving === 'no_show' && schoolId && <NoShowDialog student={movingStudent(student)} schoolId={schoolId} onClose={() => setMoving(null)} />}
      {canEdit && (
        <>
          <EnrollExistingStudentModal open={actions.enrollModalOpen} onClose={() => actions.setEnrollModalOpen(false)} student={student} />
          <EditStudentModal open={actions.editModalOpen} onClose={() => actions.setEditModalOpen(false)} student={student} />
          <AddToSectionModal open={actions.addToSectionModalOpen} onClose={() => actions.setAddToSectionModalOpen(false)} student={student} />
          <AddGuardianModal open={actions.addGuardianModalOpen} onClose={() => actions.setAddGuardianModalOpen(false)} student={student} />
          <EditGuardianModal open={actions.editGuardianId !== null} onClose={actions.closeEditGuardian} student={student} guardianId={actions.editGuardianId} />
          {givingLogin && schoolId && <GiveLoginDialog studentId={student.studentId} name={student.fullName} email={student.contactInfo?.email} schoolId={schoolId} t={t} onClose={() => setGivingLogin(false)} />}
          {reEnrolling && schoolId && <ReEnrollStudentDialog student={student} schoolId={schoolId} onClose={() => setReEnrolling(false)} onDone={() => setReEnrolling(false)} />}
        </>
      )}
      {sheet === 'documents' && <DocumentsSheet studentId={student.studentId} schoolId={schoolId} canEdit={canEdit} onClose={() => setSheet(null)} />}
      {sheet === 'demographics' && canEdit && <DemographicsSheet student={student} schoolId={schoolId} onClose={() => setSheet(null)} />}
      {canDelete && removing && (
        <RemoveStudentDialog
          studentId={student.studentId}
          name={student.fullName ?? ''}
          schoolId={schoolId}
          busy={remove.isPending}
          onCancel={() => setRemoving(false)}
          onConfirm={async () => {
            await remove.mutateAsync(student.studentId)
            setRemoving(false)
            void navigate({ to: '/students', search: {} as never })
          }}
        />
      )}
    </AcademicsPage>
  )
}
