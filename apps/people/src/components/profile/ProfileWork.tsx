/**
 * Profile › Work: the schools this person is assigned to (an organization
 * admin edits and ends them) and the classes they teach this year, by day.
 */
import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import { AlertTriangle, Edit2, Loader2, Plus, School, Trash2 } from 'lucide-react'
import type { StaffAssignmentResponseDto } from '@aibrains/shared-types'
import { useTranslation } from '@edforge/i18n'
import { localDigits } from '@edforge/date-utils'
import { Button } from '@edforge/ui'
import { apiGet } from '../../lib/api'
import { useRemoveAssignment, useStaffAssignments } from '../../hooks'
import { useConfirm } from '../people-ui/confirm'
import { AssignToSchoolModal, EditAssignmentModal } from '../staff'
import { jobKey, type Teaching } from '../../lib/people'
import { formatDate } from '../../lib/utils'
import { ClassSchedule } from './ClassSchedule'

export function ProfileWork({ staffId, staffName, teaching, schoolId, schoolMap, schoolDays, yearName, canManage }: {
    staffId: string
    staffName: string
    teaching: Teaching
    schoolId: string | null
    schoolMap: Map<string, string>
    schoolDays: readonly number[]
    yearName?: string
    /** Assign, edit and end assignments: an organization admin. */
    canManage: boolean
}) {
    const { t } = useTranslation('people')
    const [adding, setAdding] = useState(false)
    const assignments = useStaffAssignments(staffId)
    const { data: sections } = useQuery<SectionData[]>({
        queryKey: ['sections', 'teacher', staffId],
        queryFn: async () => {
            try {
                const response = await apiGet<{ items: SectionData[] } | SectionData[]>('/academics/sections', { teacherId: staffId })
                return Array.isArray(response) ? response : response.items ?? []
            } catch {
                return []
            }
        },
        enabled: !!staffId,
        staleTime: 60_000,
        retry: false,
    })
    return (
        <div className="flex flex-col gap-4">
            {canManage && (
                <div className="flex justify-end">
                    <Button size="sm" variant="outline" onClick={() => setAdding(true)}>
                        <Plus className="h-4 w-4" aria-hidden="true" />
                        {t('actions.assignToSchool')}
                    </Button>
                </div>
            )}
            <Assignments canManage={canManage} schoolDays={schoolDays} assignments={assignments.data} isLoading={assignments.isPending} staffId={staffId} schoolMap={schoolMap} sections={sections} teaching={teaching} schoolId={schoolId} yearName={yearName} />
            <AssignToSchoolModal open={adding} onClose={() => setAdding(false)} staffId={staffId} staffName={staffName} />
        </div>
    )
}

interface SectionData {
    sectionId: string
    courseId: string
    courseName?: string
    courseCode?: string
    sectionNumber: string
    sectionName?: string
    schoolId: string
    primaryTeacherId: string
    primaryTeacherName?: string
    periodName?: string
    locationRoomNumber?: string
    currentEnrollment: number
    maxEnrollment: number
    isActive: boolean
}

function Assignments({
    assignments,
    isLoading,
    staffId,
    schoolMap,
    sections,
    teaching,
    yearName,
    schoolId,
    schoolDays,
    canManage = false,
}: {
    /** Edit and remove each assignment: a school admin, as Assign to school. */
    canManage?: boolean
    assignments: StaffAssignmentResponseDto[] | undefined
    isLoading: boolean
    staffId: string
    schoolMap: Map<string, string>
    sections: SectionData[] | undefined
    teaching: Teaching
    yearName?: string
    schoolId: string | null
    schoolDays: readonly number[]
}) {
    const { t, i18n } = useTranslation('people')
    const rooms = useMemo(() => {
        const detail = new Map((sections ?? []).map((x) => [x.sectionId, x]))
        return teaching.classrooms.map((c): SectionData => {
            const d = detail.get(c.sectionId)
            return {
                sectionId: c.sectionId,
                courseId: d?.courseId ?? '',
                courseName: d?.courseName ?? c.courseName,
                courseCode: d?.courseCode ?? c.courseCode,
                sectionNumber: d?.sectionNumber ?? c.sectionIdentifier ?? c.sectionNumber ?? '',
                sectionName: d?.sectionName,
                schoolId: d?.schoolId ?? schoolId ?? '',
                primaryTeacherId: d?.primaryTeacherId ?? c.primaryTeacherId ?? '',
                periodName: d?.periodName,
                locationRoomNumber: d?.locationRoomNumber,
                currentEnrollment: c.currentEnrollment ?? c.enrolledCount ?? c.studentCount ?? 0,
                maxEnrollment: c.maxEnrollment ?? d?.maxEnrollment ?? 0,
                isActive: true,
            }
        })
    }, [sections, teaching.classrooms, schoolId])
    const removeAssignment = useRemoveAssignment()
    const [removingId, setRemovingId] = useState<string | null>(null)
    const [editingAssignment, setEditingAssignment] = useState<StaffAssignmentResponseDto | null>(null)
    const { ask, sheet: confirmSheet } = useConfirm()

    const handleRemoveAssignment = async (assignmentId: string) => {
        if (!(await ask({ title: t('common.phone.removeAssignment'), body: t('assignments.removeConfirm'), confirmLabel: t('common.phone.remove'), tone: 'danger' }))) return

        setRemovingId(assignmentId)
        try {
            await removeAssignment.mutateAsync({ staffId, assignmentId })
            toast.success(t('assignments.toasts.removed'))
        } catch (error) {
            // Ending an assignment returns 500 until edforge#1527 ships; say so instead of a generic failure.
            const status = (error as { response?: { status?: number } } | null)?.response?.status
            toast.error(t(status !== undefined && status >= 500 ? 'assignments.toasts.endFailed' : 'assignments.toasts.removeFailed'))
        } finally {
            setRemovingId(null)
        }
    }

    // Calculate total FTE across active assignments
    const activeAssignments = assignments?.filter(a => !a.endDate || new Date(a.endDate) >= new Date()) ?? []
    const totalFTE = activeAssignments.reduce((sum, a) => sum + (a.fullTimeEquivalency ?? 0), 0)
    const hasAssignments = assignments && assignments.length > 0
    const roleLabel = (role: string) => t(jobKey(role), { defaultValue: role })

    return (
        <div className="space-y-4"
        >
            {/* Section Label */}
            <div>
                <h3 className="text-sm font-semibold text-[rgb(var(--text-tertiary))] uppercase tracking-wider">{t('sections.schoolAssignments')}</h3>
            </div>

            {/* FTE Indicator */}
            {hasAssignments && activeAssignments.some(a => typeof a.fullTimeEquivalency === 'number') && (
                <div className="rounded-lg border border-[rgb(var(--border-secondary))] p-3">
                    <div className="flex items-center justify-between mb-1.5">
                        <span className="text-xs font-medium text-[rgb(var(--text-tertiary))]">{t('assignments.totalFte')}</span>
                        <span className={`text-xs font-bold ${totalFTE > 1 ? 'text-[rgb(var(--state-danger-fg))] ' : 'text-[rgb(var(--text-primary))]'}`}>
                            {totalFTE.toFixed(2)}
                        </span>
                    </div>
                    <div className="w-full bg-[rgb(var(--background-tertiary))] rounded-full h-1.5">
                        <div
                            className={`h-1.5 rounded-full transition-all ${totalFTE > 1 ? 'bg-[rgb(var(--state-danger-fg))]' : totalFTE > 0.8 ? 'bg-[rgb(var(--state-warning-border))]' : 'bg-[rgb(var(--tint))]'}`}
                            style={{ width: `${Math.min(totalFTE * 100, 100)}%` }}
                        />
                    </div>
                    {totalFTE > 1 && (
                        <p className="text-xs text-[rgb(var(--state-danger-fg))]  mt-1 flex items-center gap-1">
                            <AlertTriangle className="w-3 h-3" />
                            {t('assignments.overcommitted')}
                        </p>
                    )}
                </div>
            )}

            {/* Assignments List */}
            <div>
                {isLoading ? (
                    <div className="space-y-2">
                        {[1, 2].map((i) => (
                            <div key={i} className="animate-pulse h-14 bg-[rgb(var(--background-secondary))] rounded-lg" />
                        ))}
                    </div>
                ) : !hasAssignments ? (
                    <div className="text-center py-12 bg-[rgb(var(--background-secondary))] rounded-lg border-2 border-dashed border-[rgb(var(--border-secondary))]">
                        <School className="w-10 h-10 mx-auto mb-3 text-[rgb(var(--text-tertiary))] opacity-40" />
                        <h4 className="text-sm font-medium text-[rgb(var(--text-secondary))] mb-1">{t('assignments.emptyTitle')}</h4>
                        <p className="text-xs text-[rgb(var(--text-tertiary))] max-w-xs mx-auto">
                            {t('assignments.emptyDescription')}
                        </p>
                    </div>
                ) : (
                    <div className="grid gap-2">
                        {assignments.map((assignment) => {
                            const schoolName = schoolMap.get(assignment.schoolId) || assignment.schoolName || t('assignments.unknownSchool')
                            const hasEnded = assignment.endDate && new Date(assignment.endDate) < new Date()
                            const isRemoving = removingId === assignment.assignmentId

                            return (
                                <div key={assignment.assignmentId}
                                    className="flex items-center justify-between p-3 rounded-lg border border-[rgb(var(--border-secondary))] bg-[rgb(var(--background-secondary))] hover:border-[rgb(var(--border-focus)/0.35)] transition-all group"
                                >
                                    <div className="min-w-0 flex-1">
                                        <div className="flex items-center gap-2">
                                            <h4 className="text-sm font-semibold text-[rgb(var(--text-primary))] truncate">
                                                {schoolName}
                                            </h4>
                                            {hasEnded && (
                                                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]  flex-shrink-0">
                                                    {t('assignments.ended')}
                                                </span>
                                            )}
                                            {assignment.isPrimary && (
                                                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-[rgb(var(--state-info-bg)/0.18)] text-[rgb(var(--tint-ink))]  flex-shrink-0">
                                                    {t('assignments.primary')}
                                                </span>
                                            )}
                                        </div>
                                        <div className="flex items-center gap-1.5 mt-0.5 flex-wrap text-xs text-[rgb(var(--text-tertiary))]">
                                            <span className="font-medium text-[rgb(var(--text-secondary))]">{roleLabel(assignment.role)}</span>
                                            {assignment.departmentName && (
                                                <>
                                                    <span className="text-[rgb(var(--border-secondary))]">&middot;</span>
                                                    <span>{assignment.departmentName}</span>
                                                </>
                                            )}
                                            {typeof assignment.fullTimeEquivalency === 'number' && (
                                                <>
                                                    <span className="text-[rgb(var(--border-secondary))]">&middot;</span>
                                                    <span className="text-[rgb(var(--state-info-fg))] ">{t('assignments.fteValue', { value: assignment.fullTimeEquivalency.toFixed(2) })}</span>
                                                </>
                                            )}
                                            <span className="text-[rgb(var(--border-secondary))]">&middot;</span>
                                            <span>
                                                {formatDate(assignment.beginDate)}
                                                {assignment.endDate && ` \u2013 ${formatDate(assignment.endDate)}`}
                                            </span>
                                        </div>
                                    </div>
                                    {canManage && (
                                    <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 pointer-coarse:opacity-100 transition-opacity flex-shrink-0 ml-3">
                                        <button
                                            type="button"
                                            onClick={() => setEditingAssignment(assignment)}
                                            className="p-2.5 rounded-md hover:bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-tertiary))] hover:text-[rgb(var(--text-primary))] transition-colors"
                                            title={t('actions.edit')}
                                            aria-label={t('actions.edit')}
                                            disabled={isRemoving}
                                        >
                                            <Edit2 className="w-3.5 h-3.5" aria-hidden="true" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleRemoveAssignment(assignment.assignmentId)}
                                            className="p-2.5 rounded-md hover:bg-[rgb(var(--state-danger-bg)/0.18)] text-[rgb(var(--text-tertiary))] hover:text-[rgb(var(--state-danger-fg))] transition-colors"
                                            title={t('assignments.remove')}
                                            aria-label={t('assignments.remove')}
                                            disabled={isRemoving}
                                        >
                                            {isRemoving ? (
                                                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                                            ) : (
                                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                            )}
                                        </button>
                                    </div>
                                    )}
                                </div>
                            )
                        })}
                    </div>
                )}
            </div>

            {/* Edit Assignment Modal */}
            <EditAssignmentModal
                open={!!editingAssignment}
                onClose={() => setEditingAssignment(null)}
                staffId={staffId}
                assignment={editingAssignment}
            />

            {/* Teaching Sections */}
            {rooms.length > 0 ? (
                <div className="mt-6 space-y-3">
                    <div className="flex items-center justify-between">
                        <h3 className="text-sm font-semibold text-[rgb(var(--text-tertiary))] uppercase tracking-wider">{t('assignments.teachingSections')}</h3>
                        <div className="flex items-center gap-3 text-xs text-[rgb(var(--text-tertiary))]">
                            <span>{yearName ? t('profile.rooms.caption', { year: yearName, n: localDigits(rooms.length, i18n.language), students: localDigits(teaching.students, i18n.language) }) : t('profile.rooms.captionNoYear', { n: localDigits(rooms.length, i18n.language), students: localDigits(teaching.students, i18n.language) })}</span>
                        </div>
                    </div>

                    <ClassSchedule
                        rooms={rooms.map((r) => {
                            const c = teaching.classrooms.find((x) => x.sectionId === r.sectionId)
                            return c ? { classroom: c, periodName: r.periodName, roomNumber: r.locationRoomNumber, enrolled: r.currentEnrollment, capacity: r.maxEnrollment, support: !!c.primaryTeacherId && c.primaryTeacherId !== staffId } : null
                        }).filter((r): r is NonNullable<typeof r> => r !== null)}
                        schoolId={schoolId}
                        schoolDays={schoolDays}
                    />
                </div>
            ) : null}
            {confirmSheet}
        </div>
    )
}

