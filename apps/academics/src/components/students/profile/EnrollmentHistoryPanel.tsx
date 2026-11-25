/**
 * Enrollment history on the student profile's Enrollment tab: every
 * enrollment of the student, every year and school in the caller's scope,
 * newest first, from the student-school associations. Each line names the
 * grade, year and school, when it started and ended, and why it ended.
 */
import type { StudentProfileResponseDto } from '@aibrains/shared-types'
import { readApiError } from '@edforge/api-client/errors'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import { ActivityTimeline, Button, InlineAlert, Skeleton, type ActivityItem, type ActivityTone } from '@edforge/ui'
import { useAcademicYears } from '../../../hooks/useSchool'
import { useStudentSchoolAssociations, useTenantSchools } from '../../../hooks/useStudentHistory'
import { useYearLabel } from '../../../hooks/useYearLabel'
import { useAcademicsI18n } from '../../../lib/i18n'
import { longDate } from '../../../lib/school-date'
import type { StudentSchoolAssociation } from '../../../services/academics.service'
import { useActiveSchoolId } from '../../../stores/app.store'
import { gradeName } from '../../school/curriculum/labels'

type Translate = (key: string, values?: Record<string, unknown>) => string

const EXIT_KEYS: Record<string, string> = {
  graduated: 'graduated',
  transferredtootherschool: 'transferred',
  transferred: 'transferred',
  droppedout: 'droppedOut',
  deceased: 'deceased',
  migrated: 'migrated',
  expelledsuspended: 'expelled',
  notenrolledcontinuing: 'notContinuing',
  other: 'other',
  'no show': 'noShow',
  'end of school year': 'yearEnd',
}

const descriptorCode = (value: string) => value.slice(value.lastIndexOf('#') + 1).trim()

/** Why an enrollment ended, in plain words; an exit type outside the list keeps its own name. */
export function exitLabel(value: string, t: Translate): string {
  const code = descriptorCode(value)
  const key = EXIT_KEYS[code.toLowerCase()]
  return key ? t(`school.students.history.exit.${key}`) : code
}

function exitTone(value: string | undefined): ActivityTone {
  if (!value) return 'teal'
  const key = EXIT_KEYS[descriptorCode(value).toLowerCase()]
  if (key === 'graduated' || key === 'yearEnd') return 'blue'
  if (key === 'transferred') return 'gold'
  return 'muted'
}

export function EnrollmentHistoryPanel({ student }: { student: StudentProfileResponseDto }) {
  const { t } = useAcademicsI18n()
  const schoolId = useActiveSchoolId()
  const associations = useStudentSchoolAssociations(student.studentId, schoolId)
  const years = useAcademicYears(schoolId ?? '')
  const schools = useTenantSchools()
  const yearLabel = useYearLabel()
  const calendar = getSchoolContext().resolvedSettings?.calendarSystem ?? 'gregorian'

  const gradeOf = (a: StudentSchoolAssociation) =>
    student.enrollmentHistory?.find((e) => e.academicYearId === a.schoolYearId && (!e.schoolId || e.schoolId === a.schoolId))?.gradeLevel ??
    (a.entryGradeLevelDescriptor ? descriptorCode(a.entryGradeLevelDescriptor) : null)
  const yearOf = (a: StudentSchoolAssociation) => {
    const year = years.data?.find((y) => y.yearId === a.schoolYearId)
    return year ? yearLabel(year) : a.schoolYear?.schoolYearDescription ?? null
  }

  const items: ActivityItem[] = [...(associations.data ?? [])]
    .sort((a, b) => b.entryDate.localeCompare(a.entryDate))
    .map((a) => {
      const grade = gradeOf(a)
      const parts = [grade && gradeName(grade, t), yearOf(a), schools.data?.find((s) => s.schoolId === a.schoolId)?.name].filter(Boolean)
      return {
        id: a.studentSchoolAssociationId,
        kind: a.exitWithdrawDate ? 'ended' : 'open',
        tone: exitTone(a.exitWithdrawDate ? a.exitWithdrawTypeDescriptor ?? 'other' : undefined),
        title: parts.join(' · ') || t('school.students.history.unknown'),
        detail: a.exitWithdrawDate
          ? t('school.students.history.ended', { reason: a.exitWithdrawTypeDescriptor ? exitLabel(a.exitWithdrawTypeDescriptor, t) : t('school.students.history.exit.other') })
          : t('school.students.history.open'),
        when: a.exitWithdrawDate
          ? t('school.students.history.range', { from: longDate(a.entryDate, calendar), to: longDate(a.exitWithdrawDate, calendar) })
          : t('school.students.history.since', { from: longDate(a.entryDate, calendar) }),
      }
    })

  return (
    <section aria-labelledby="enrollment-history-title" className="flex flex-col gap-3">
      <h3 id="enrollment-history-title" className="text-sm font-semibold text-[rgb(var(--text-primary))]">{t('school.students.history.title')}</h3>
      {associations.isPending ? (
        <Skeleton className="h-24 w-full" />
      ) : associations.isError ? (
        readApiError(associations.error).status === 403 ? (
          <InlineAlert variant="info">{t('school.students.history.role')}</InlineAlert>
        ) : (
          <InlineAlert variant="danger">
            <span className="flex flex-wrap items-center gap-3">
              {t('school.students.history.failed')}
              <Button variant="outline" size="sm" onClick={() => associations.refetch()}>{t('school.students.history.retry')}</Button>
            </span>
          </InlineAlert>
        )
      ) : (
        <ActivityTimeline label={t('school.students.history.title')} items={items} empty={t('school.students.history.empty')} showOlderLabel="" />
      )}
    </section>
  )
}
