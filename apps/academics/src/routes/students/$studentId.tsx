/**
 * Student Profile Page
 *
 * Dynamic route: /academics/students/:studentId
 *
 * Design aligned with Staff Detail page (apps/people):
 * - Compact header with initials avatar, status dot, metadata row
 * - Framer-motion animated tab bar with sliding underline indicator
 * - AnimatePresence for smooth tab content transitions
 *
 * Sprint 2 - Ticket 2.9: Assemble Student Profile Page
 */

import { useCallback, useState } from 'react'
import { useParams, useSearch, useNavigate } from '@tanstack/react-router'
import { useResourcePermissions } from '@edforge/abac'
import { useTranslation } from '@edforge/i18n'
import { z } from 'zod'
import { motion, AnimatePresence } from 'framer-motion'
import {
  RefreshCw,
  User,
  GraduationCap,
  Users,
  BarChart3,
  IdCard,
  FolderOpen,
} from 'lucide-react'
import { Button, MobilePageFrame, Tabs, useIsPhone, type MoreMenuItem, type TabItem } from '@edforge/ui'
import { AnimatedIcon, type IconName } from '@edforge/ui/motion'
import { useCurrentAcademicYear, useDeleteStudent, useStudentAtSchool, useStudentProfile, useStudentProfileActions } from '../../hooks'
import { canReEnroll, statusGroup } from '../../lib/school/students'
import { useActiveSchoolId } from '../../stores/app.store'
import { NotFound, PermissionDenied } from '../../components/common'
import {
  ProfileHeader,
  ProfileHeaderSkeleton,
  OverviewTab,
  OverviewTabSkeleton,
  EnrollmentTab,
  FamilyTab,
  ProfileTab,
  DemographicsTab,
  DocumentsTab,
} from '../../components/students/profile'
import { EnrollExistingStudentModal } from '../../components/enrollment/EnrollExistingStudentModal'
import { EditStudentModal } from '../../components/students/EditStudentModal'
import { AddToSectionModal } from '../../components/students/profile/AddToSectionModal'
import { ChangeSectionModal } from '../../components/students/profile/ChangeSectionModal'
import { AddGuardianModal } from '../../components/students/profile/AddGuardianModal'
import { EditGuardianModal } from '../../components/students/profile/EditGuardianModal'
import { HistoricalRecordBanner } from '../../components/students/profile/HistoricalRecordBanner'
import { useGuardianLinkRepair } from '../../components/students/profile/useGuardianLinkRepair'
import { GiveLoginDialog } from '../../components/students/GiveLoginDialog'
import { ReEnrollStudentDialog } from '../../components/school/students/ReEnrollDialog'
import { RemoveStudentDialog } from '../../components/school/students/RemoveStudentDialog'
import { NoShowDialog, TransferSchoolDialog, movingStudent } from '../../components/school/students/MoveStudentDialogs'
import type { StudentProfileWave1 } from '../../types/wave1'
import { PhoneStudent } from '../../components/students/profile/phone/PhoneStudent'
import { PhoneResults } from '../../components/students/profile/phone/PhoneResults'
import { PhoneStudentSection } from '../../components/students/profile/phone/PhoneStudentSection'

// ============================================================================
// CONSTANTS
// ============================================================================

type TabId = 'overview' | 'profile' | 'enrollment' | 'family' | 'documents' | 'demographics'

const TAB_IDS: { id: TabId; icon: typeof User }[] = [
  { id: 'overview', icon: BarChart3 },
  { id: 'profile', icon: User },
  { id: 'enrollment', icon: GraduationCap },
  { id: 'family', icon: Users },
  { id: 'documents', icon: FolderOpen },
  { id: 'demographics', icon: IdCard },
]

// Signature glyph per tab (clean counterparts only); unmapped tabs stay static.
const TAB_SIGNATURE: Partial<Record<TabId, IconName>> = {
  overview: 'overview',
  profile: 'account',
  enrollment: 'academics',
  family: 'people',
}

// ============================================================================
// ROUTE PARAMS VALIDATION
// ============================================================================

const studentIdSchema = z.string().uuid('Invalid student ID format')

function isValidUUID(id: string): boolean {
  return studentIdSchema.safeParse(id).success
}

// ============================================================================
// LOADING STATE
// ============================================================================

function ProfileLoadingState() {
  return (
    <div className="min-h-full">
      <div className="max-w-full mx-auto px-6 py-6 space-y-0">
        <div className="pb-6">
          <ProfileHeaderSkeleton />
        </div>
        {/* Tab bar skeleton */}
        <div className="flex items-center space-x-1 border-b border-[rgb(var(--border-primary))]">
          {[80, 100, 70, 85].map((w, i) => (
            <div key={i} className="px-4 py-3">
              <div
                className="h-4 rounded animate-pulse bg-[rgb(var(--background-tertiary))]"
                style={{ width: w }}
              />
            </div>
          ))}
        </div>
        <div className="min-h-128 pt-6">
          <OverviewTabSkeleton />
        </div>
      </div>
    </div>
  )
}

// ============================================================================
// ERROR STATE
// ============================================================================

function ProfileErrorState({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation('academics')
  return (
    <div className="min-h-[60vh] flex items-center justify-center px-6">
      <div className="text-center max-w-md">
        <div className="w-14 h-14 mx-auto mb-4 rounded-full bg-[rgb(var(--state-danger-bg)/0.18)] flex items-center justify-center">
          <User className="w-7 h-7 text-[rgb(var(--state-danger-fg))]" />
        </div>
        <h2 className="text-xl font-semibold text-[rgb(var(--text-primary))] mb-2">
          {t('error.failedToLoad')}
        </h2>
        <p className="text-[rgb(var(--text-secondary))] mb-6">
          {t('error.failedToLoadDescription')}
        </p>
        <Button onClick={onRetry} variant="outline">
          <RefreshCw className="w-4 h-4 mr-2" />
          {t('error.retry')}
        </Button>
      </div>
    </div>
  )
}

// ============================================================================
// MAIN COMPONENT
// ============================================================================

export function StudentProfilePage() {
  const params = useParams({ from: '/students/$studentId' })
  const studentId = params.studentId
  const schoolId = useActiveSchoolId()
  const navigate = useNavigate()
  // URL-synced active tab (deep-linkable / shareable). The route's
  // validateSearch defaults invalid/absent values to undefined → 'overview'.
  const { tab, card, family: fromFamily } = useSearch({ from: '/students/$studentId' })
  const isPhone = useIsPhone()
  // `classes` and `results` are phone screens; a desktop opens the overview for them.
  const activeTab: TabId = !tab || tab === 'classes' || tab === 'results' ? 'overview' : tab
  const setActiveTab = useCallback(
    (next: TabId) => {
      navigate({ to: '/students/$studentId', params: { studentId }, search: { tab: next }, replace: true })
    },
    [navigate, studentId],
  )
  const { t } = useTranslation('academics')

  // ABAC: check student permissions
  const studentPerms = useResourcePermissions('students')
  const canEdit = !!studentPerms.edit
  const canDelete = !!studentPerms.delete
  const canMove = !!useResourcePermissions('enrollment').edit
  const canSchedule = !!useResourcePermissions('scheduling').edit

  // Actions hook — must be called before any conditional returns (Rules of Hooks)
  const actions = useStudentProfileActions()
  const deleteStudentMutation = useDeleteStudent()
  const linkRepair = useGuardianLinkRepair(studentId, schoolId)
  const [givingLogin, setGivingLogin] = useState(false)
  const [reEnrolling, setReEnrolling] = useState(false)
  const [moving, setMoving] = useState<'transfer' | 'no_show' | null>(null)
  const [removing, setRemoving] = useState(false)
  const { data: currentYear } = useCurrentAcademicYear(schoolId || '', canEdit || canMove)

  // Validate UUID format
  const isValidId = isValidUUID(studentId)

  // A school the student left reads only who they were and their years there.
  const atSchool = useStudentAtSchool(studentId, schoolId, isValidId)
  const historical = atSchool.data && 'historical' in atSchool.data ? atSchool.data : null

  // Fetch student profile — pass schoolId to avoid "School context required" 403
  const {
    data: student,
    isLoading,
    isError,
    error,
    refetch,
  } = useStudentProfile({
    studentId,
    schoolId: schoolId || undefined,
    enabled: isValidId,
  })

  // Handle invalid UUID
  if (!isValidId) {
    return <NotFound type="student" />
  }

  // Loading state
  if (isLoading) {
    return isPhone ? <MobilePageFrame title={t('studentsModule.phone.student.loading')} titleDisplay="hidden" chrome="pushed" state="loading">{null}</MobilePageFrame> : <ProfileLoadingState />
  }

  // The profile is closed to this school, but its record of the student stays readable.
  if (isError && historical) {
    return (
      <div className="min-h-full">
        <div className="max-w-full mx-auto px-6 py-6 flex flex-col gap-4">
          <h1 className="text-2xl font-bold tracking-tight text-[rgb(var(--text-primary))]">{historical.fullName}</h1>
          <HistoricalRecordBanner record={historical} />
        </div>
      </div>
    )
  }

  // Error state
  if (isError) {
    const status = (error as any)?.response?.status
    if (status === 404) {
      return <NotFound type="student" />
    }
    if (status === 403) {
      return (
        <PermissionDenied
          resource="student profile"
          action="view"
          message={t('error.noPermission')}
          showBackButton
        />
      )
    }
    return <ProfileErrorState onRetry={() => refetch()} />
  }

  // No data
  if (!student) {
    return <NotFound type="student" />
  }

  const tabContent = (id: TabId) => (
    <>
              {id === 'overview' && (
                <OverviewTab student={student} />
              )}
              {id === 'profile' && (
                <ProfileTab student={student} />
              )}
              {id === 'enrollment' && (
                <EnrollmentTab
                  student={student}
                  onEnroll={canEdit ? actions.openEnroll : undefined}
                  onAddToSection={canEdit ? actions.openAddToSection : undefined}
                  onChangeSection={canEdit && canSchedule ? actions.openChangeSection : undefined}
                />
              )}
              {id === 'family' && (
                <FamilyTab
                  student={student}
                  schoolId={schoolId || undefined}
                  onAddGuardian={canEdit ? actions.openAddGuardian : undefined}
                  onEditGuardian={canEdit ? actions.openEditGuardian : undefined}
                  onRepairLink={canEdit && schoolId ? linkRepair.repair : undefined}
                  repairingId={linkRepair.repairingId}
                  canEdit={canEdit}
                />
              )}
              {id === 'documents' && (
                <DocumentsTab studentId={student.studentId} schoolId={schoolId || undefined} canEdit={canEdit} />
              )}
              {id === 'demographics' && (
                <DemographicsTab student={student} canEdit={canEdit} />
              )}
    </>
  )

  const overlays = (
    <>
      {moving === 'transfer' && schoolId && <TransferSchoolDialog student={movingStudent(student)} schoolId={schoolId} onClose={() => setMoving(null)} />}
      {moving === 'no_show' && schoolId && <NoShowDialog student={movingStudent(student)} schoolId={schoolId} onClose={() => setMoving(null)} />}

      {/* Modals — only rendered when user has edit permission */}
      {canEdit && (
        <>
          <EnrollExistingStudentModal
            open={actions.enrollModalOpen}
            onClose={() => actions.setEnrollModalOpen(false)}
            student={student}
          />
          <EditStudentModal
            open={actions.editModalOpen}
            onClose={() => actions.setEditModalOpen(false)}
            student={student}
          />
          <AddToSectionModal
            open={actions.addToSectionModalOpen}
            onClose={() => actions.setAddToSectionModalOpen(false)}
            student={student}
          />
          <ChangeSectionModal
            open={actions.changeSectionModalOpen}
            onClose={() => actions.setChangeSectionModalOpen(false)}
            student={student}
          />
          <AddGuardianModal
            open={actions.addGuardianModalOpen}
            onClose={() => actions.setAddGuardianModalOpen(false)}
            student={student}
          />
          <EditGuardianModal
            open={actions.editGuardianId !== null}
            onClose={actions.closeEditGuardian}
            student={student}
            guardianId={actions.editGuardianId}
          />
          {givingLogin && schoolId && (
            <GiveLoginDialog
              studentId={student.studentId}
              name={student.fullName}
              email={student.contactInfo?.email}
              schoolId={schoolId}
              t={t}
              onClose={() => setGivingLogin(false)}
            />
          )}
          {reEnrolling && schoolId && (
            <ReEnrollStudentDialog student={student} schoolId={schoolId} onClose={() => setReEnrolling(false)} onDone={() => setReEnrolling(false)} />
          )}
          {removing && (
            <RemoveStudentDialog
              studentId={student.studentId}
              name={student.fullName ?? ''}
              schoolId={schoolId ?? ''}
              busy={deleteStudentMutation.isPending}
              onCancel={() => setRemoving(false)}
              onConfirm={async () => {
                await deleteStudentMutation.mutateAsync(student.studentId)
                setRemoving(false)
                void navigate({ to: '/students', search: {} as never })
              }}
            />
          )}
        </>
      )}
    </>
  )

  if (isPhone) {
    const p = student as StudentProfileWave1
    const more: MoreMenuItem[] = [
      ...(canEdit ? [{ label: t('actions.editStudent'), onSelect: actions.openEdit }] : []),
      ...(canEdit && (student.classrooms ?? []).length === 0 ? [{ label: t('actions.addToSection'), onSelect: actions.openAddToSection }] : []),
      ...(canEdit ? [{ label: t('actions.schoolEnrollment'), onSelect: actions.openEnroll }] : []),
      ...(canEdit && schoolId && p.hasLogin === false ? [{ label: t('school.students.login.action'), onSelect: () => setGivingLogin(true) }] : []),
      ...(canEdit && schoolId && currentYear?.yearId && canReEnroll(student.status) ? [{ label: t('school.students.reEnroll.action'), onSelect: () => setReEnrolling(true) }] : []),
      ...(canMove && schoolId && currentYear?.yearId && statusGroup(student.status) !== 'left'
        ? (['transfer', 'no_show'] as const).map((kind) => ({ label: t(`school.students.move.action.${kind}`), onSelect: () => setMoving(kind), danger: true }))
        : []),
      ...(canDelete ? [{ label: t('school.students.remove.action'), onSelect: () => setRemoving(true), danger: true }] : []),
    ]
    return (
      <>
        {tab === 'results' ? (
          <PhoneResults student={student} cardId={card} fromFamily={fromFamily} />
        ) : tab && tab !== 'overview' ? (
          <PhoneStudentSection student={student} section={tab} fromFamily={fromFamily}>
            {tab !== 'classes' && tabContent(tab)}
          </PhoneStudentSection>
        ) : (
          <PhoneStudent student={student} fromFamily={fromFamily} more={more} />
        )}
        {overlays}
      </>
    )
  }

  // ============================================================================
  // RENDER
  // ============================================================================

  return (
    <div className="min-h-full">
      <div className="max-w-full mx-auto px-6 py-6 space-y-0">
        {/* Profile Header */}
        <div className="pb-6 flex flex-col gap-4">
          <ProfileHeader
            student={student as StudentProfileWave1}
            onEdit={canEdit ? actions.openEdit : undefined}
            onEnroll={canEdit ? actions.openEnroll : undefined}
            onGiveLogin={canEdit && schoolId && (student as StudentProfileWave1).hasLogin === false ? () => setGivingLogin(true) : undefined}
            onReEnroll={canEdit && schoolId && currentYear?.yearId && canReEnroll(student.status) ? () => setReEnrolling(true) : undefined}
            onMove={canMove && schoolId && currentYear?.yearId && statusGroup(student.status) !== 'left' ? setMoving : undefined}
            onRemove={canDelete ? () => setRemoving(true) : undefined}
            canEdit={canEdit}
          />
          {historical && <HistoricalRecordBanner record={historical} />}
        </div>

        {/* Tabs — shared @edforge/ui primitive (house standard, accessible) */}
        <Tabs
          aria-label={t('studentProfile.tabsAria')}
          value={activeTab}
          onChange={(value) => setActiveTab(value as TabId)}
          className="overflow-x-auto no-scrollbar"
          tabs={TAB_IDS.map((tab): TabItem => {
            const Icon = tab.icon
            const sig = TAB_SIGNATURE[tab.id]
            return {
              id: tab.id,
              label: (
                <span className="flex items-center gap-2">
                  <AnimatedIcon name={sig} icon={Icon} size={16} applyAccent={false} />
                  {t(`tabs.${tab.id}`)}
                </span>
              ),
            }
          })}
        />

        {/* Tab Content with AnimatePresence */}
        <div className="min-h-128 pt-6">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.25, ease: 'easeOut' }}
            >
              {tabContent(activeTab)}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      {overlays}
    </div>
  )
}

export default StudentProfilePage
