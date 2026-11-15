/**
 * SectionRoster Component
 *
 * Displays and manages enrolled students for a section using the TanstackDataTable.
 * Supports add (via StudentSelector modal) and remove operations.
 */

import { useState, useMemo } from 'react'
import {
  Users,
  UserPlus,
  MoreHorizontal,
  Loader2,
  UserMinus,
} from 'lucide-react'
import type { SectionResponseDto, StudentSectionResponseDto } from '@aibrains/shared-types'
import { TanstackDataTable, createActionsColumn, StatusBadge, type ColumnDef } from '@edforge/ui'
import { useSectionRoster, useRemoveStudent } from '../../hooks/useSections'
import { useActiveSchoolId } from '../../stores/app.store'
import {
  getCapacityColor,
  getCapacityPercent,
} from '../../schemas/section.form'
import { ConfirmationDialog } from '../common/ConfirmationDialog'
import { StudentSelector } from '../common/StudentSelector'
import { UserAvatar } from '../common/UserAvatar'
import { useAcademicsI18n } from '../../lib/i18n'

// ============================================================================
// TYPES
// ============================================================================

interface SectionRosterProps {
  section: SectionResponseDto
}

// ============================================================================
// ROW ACTIONS DROPDOWN
// ============================================================================

function RowActions({
  onRemove,
  isRemoving,
  studentName,
}: {
  onRemove: () => void
  isRemoving: boolean
  studentName: string
}) {
  const [open, setOpen] = useState(false)
  const { t } = useAcademicsI18n()

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        disabled={isRemoving}
        className="p-1.5 rounded-md text-text-tertiary hover:text-text-primary hover:bg-surface-secondary transition-colors disabled:opacity-50"
        aria-label={t('tables.sectionRoster.actions.forStudent', { studentName })}
        aria-haspopup="true"
        aria-expanded={open}
      >
        {isRemoving ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <MoreHorizontal className="w-4 h-4" />
        )}
      </button>

      {open && (
        <>
          {/* Backdrop to close dropdown */}
          <div
            className="fixed inset-0 z-10"
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />
          <div className="absolute right-0 top-full mt-1 z-20 w-48 rounded-lg border border-border-secondary bg-surface-primary shadow-lg py-1">
            <button
              type="button"
              onClick={() => {
                setOpen(false)
                onRemove()
              }}
              className="flex items-center gap-2 w-full px-3 py-2 text-sm text-[rgb(var(--state-danger-fg))] hover:bg-[rgb(var(--state-danger-bg)/0.18)] dark:hover:bg-[rgb(var(--state-danger-bg)/0.18)] transition-colors"
            >
              <UserMinus className="w-4 h-4" />
              {t('tables.sectionRoster.actions.removeFromSection')}
            </button>
          </div>
        </>
      )}
    </div>
  )
}

// ============================================================================
// COMPACT CAPACITY HEADER
// ============================================================================

function CapacityBar({
  current,
  max,
  isFull,
  onAddStudents,
}: {
  current: number
  max: number
  isFull: boolean
  onAddStudents: () => void
}) {
  const percent = getCapacityPercent(current, max)
  const barColor = getCapacityColor(current, max)
  const { t } = useAcademicsI18n()

  return (
    <div className="flex items-center gap-4">
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <span className="text-sm font-medium text-text-primary whitespace-nowrap">
          {t('tables.sectionRoster.capacity', { current, max })}
        </span>
        <div className="h-1 flex-1 max-w-32 bg-surface-secondary rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all ${barColor}`}
            style={{ width: `${percent}%` }}
          />
        </div>
      </div>
      <button
        type="button"
        onClick={onAddStudents}
        disabled={isFull}
        className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[rgb(var(--action-secondary-fg))] hover:text-[rgb(var(--text-primary))] bg-[rgb(var(--state-info-bg)/0.18)] hover:bg-[rgb(var(--state-info-bg)/0.26)]  dark:hover:bg-[rgb(var(--state-info-bg)/0.18)] rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        aria-label={t('tables.sectionRoster.actions.addStudents')}
      >
        <UserPlus className="w-3.5 h-3.5" />
        {t('tables.sectionRoster.actions.addStudents')}
      </button>
    </div>
  )
}

// ============================================================================
// SECTION ROSTER
// ============================================================================

export function SectionRoster({ section }: SectionRosterProps) {
  const { t, dataTableLabels, formatDate } = useAcademicsI18n()
  const schoolId = useActiveSchoolId() || ''
  const [showSelector, setShowSelector] = useState(false)
  const [removeTarget, setRemoveTarget] = useState<StudentSectionResponseDto | null>(null)

  const { data: roster, isLoading } = useSectionRoster({
    sectionId: section.sectionId,
    schoolId,
  })

  const removeMutation = useRemoveStudent()

  const students = useMemo(() => roster?.students ?? [], [roster?.students])
  const enrolledStudentIds = useMemo(() => students.map((s) => s.studentId), [students])

  const handleRemove = async () => {
    if (!removeTarget) return
    await removeMutation.mutateAsync({
      sectionId: section.sectionId,
      schoolId,
      studentId: removeTarget.studentId,
    })
    setRemoveTarget(null)
  }

  const isFull = section.currentEnrollment >= section.maxEnrollment

  // ---- Column Definitions ----
  const columns: ColumnDef<StudentSectionResponseDto, unknown>[] = useMemo(
    () => [
      {
        accessorKey: 'studentName',
        header: t('tables.sectionRoster.columns.name'),
        size: 240,
        cell: ({ row }) => {
          const student = row.original
          const displayName = student.studentName || student.studentId
          return (
            <div className="flex items-center gap-3">
              <UserAvatar
                userId={student.studentId}
                userName={displayName}
                role="student"
                size="md"
              />
              <span className="text-sm font-medium text-text-primary truncate">
                {displayName}
              </span>
            </div>
          )
        },
      },
      {
        accessorKey: 'studentNumber',
        header: t('tables.sectionRoster.columns.studentId'),
        size: 140,
        cell: ({ row }) => {
          const studentNumber = row.original.studentNumber
          return studentNumber ? (
            <span className="text-sm font-mono text-text-secondary">
              {studentNumber}
            </span>
          ) : (
            <span className="text-sm text-text-tertiary">&mdash;</span>
          )
        },
      },
      {
        accessorKey: 'currentGradeLevel',
        header: t('tables.sectionRoster.columns.grade'),
        size: 100,
        cell: ({ row }) => {
          const gradeLevel = row.original.currentGradeLevel
          return gradeLevel ? (
            <StatusBadge tone="neutral">{gradeLevel}</StatusBadge>
          ) : (
            <span className="text-sm text-text-tertiary">&mdash;</span>
          )
        },
      },
      {
        accessorKey: 'enrolledAt',
        header: t('tables.sectionRoster.columns.enrolled'),
        size: 130,
        cell: ({ row }) => (
          <span className="text-sm text-text-secondary">
            {formatDate(row.original.enrolledAt)}
          </span>
        ),
      },
      createActionsColumn<StudentSectionResponseDto>({
        cell: ({ row }) => {
          const student = row.original
          const displayName = student.studentName || student.studentId
          const isCurrentlyRemoving =
            removeMutation.isPending &&
            removeMutation.variables?.studentId === student.studentId
          return (
            <RowActions
              onRemove={() => setRemoveTarget(student)}
              isRemoving={isCurrentlyRemoving}
              studentName={displayName}
            />
          )
        },
      }),
    ],
    [removeMutation.isPending, removeMutation.variables?.studentId, formatDate, t]
  )

  return (
    <div className="space-y-4">
      {/* Instructor Card */}
      {section.primaryTeacherId && (
        <div className="flex items-center gap-3 px-4 py-3 bg-surface-secondary/60 rounded-lg border border-border-secondary">
          <UserAvatar
            userId={section.primaryTeacherId}
            userName={section.primaryTeacherName || t('common.teacher')}
            role="staff"
            size="md"
          />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-text-primary truncate">
              {section.primaryTeacherName || t('common.teacher')}
            </p>
            <p className="text-xs text-text-tertiary">{t('common.primaryInstructor')}</p>
          </div>
          <StatusBadge tone="info" className="flex-shrink-0">
            {t('common.teacher')}
          </StatusBadge>
        </div>
      )}

      {/* Compact Capacity Header */}
      <CapacityBar
        current={roster?.totalCount ?? section.currentEnrollment}
        max={section.maxEnrollment}
        isFull={isFull}
        onAddStudents={() => setShowSelector(true)}
      />

      {/* Data Table */}
      <TanstackDataTable
        columns={columns}
        data={students}
        getRowId={(student) => student.studentId}
        isLoading={isLoading}
        tableId="academics.section-roster"
        enableSorting={true}
        searchPlaceholder={t('tables.sectionRoster.search')}
        pagination={{ pageSize: 20 }}
        emptyState={{
          icon: <Users className="w-10 h-10" />,
          title: t('tables.sectionRoster.empty.title'),
          description: t('tables.sectionRoster.empty.description'),
          action: {
            label: t('tables.sectionRoster.actions.addStudents'),
            onClick: () => setShowSelector(true),
          },
        }}
        labels={dataTableLabels}
        onRowClick={(_student) => {
          // Row click preserved for future navigation
        }}
        maxHeight="calc(100vh - 13rem)"
      />

      {/* Student Selector Modal */}
      <StudentSelector
        open={showSelector}
        onClose={() => setShowSelector(false)}
        section={section}
        rosterStudentIds={enrolledStudentIds}
        rosterCount={roster?.totalCount}
        rosterLoaded={!isLoading && !!roster}
      />

      {/* Remove Confirmation */}
      <ConfirmationDialog
        open={!!removeTarget}
        onClose={() => setRemoveTarget(null)}
        onConfirm={handleRemove}
        title={t('tables.sectionRoster.confirmRemove.title')}
        description={t('tables.sectionRoster.confirmRemove.description', {
          studentName: removeTarget?.studentName || t('tables.sectionRoster.confirmRemove.fallbackStudent'),
        })}
        confirmText={t('tables.sectionRoster.confirmRemove.confirm')}
        variant="destructive"
        isLoading={removeMutation.isPending}
      />
    </div>
  )
}
