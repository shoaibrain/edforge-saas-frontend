/** The reads behind a student's record. Each runs only for a reader the page shows it to. */
import { useQuery } from '@tanstack/react-query'
import { usePersonas } from '@edforge/abac'
import { useFeature } from '@edforge/api-client/features'
import { useSchoolToday } from '@edforge/date-utils'
import { isRefusal, readApiError } from '@edforge/api-client/errors'
import { useInvoices } from '@edforge/finance-services'
import type { StudentProfileResponseDto } from '@aibrains/shared-types'
import { useCurrentAcademicYear, useGradingPeriods } from '../../../hooks'
import { useStudentAttendance } from '../../../hooks/useAttendance'
import { useStudentClassAttendance } from '../../../hooks/useStudentClassAttendance'
import { useResultCards } from '../../../hooks/useResultCards'
import { useYearExams } from '../../../hooks/useExams'
import { getHealthAlert } from '../../../services/health-alert.service'
import { isOmitted } from '../../../lib/school/optional-fields'
import { money, recordPersona, recordSees, term } from '../../../lib/school/record'
import { useGradePapers, useHomeworkDue } from './useComingUp'

export function useStudentRecord(student: StudentProfileResponseDto, schoolId: string) {
  const personas = usePersonas(undefined, schoolId)
  const persona = recordPersona(personas)
  // Only the school nurse writes the line staff read, whatever else they are.
  const writesAlert = useFeature('acadHealthAlert') && personas.includes('nurse')
  // A parent is shown papers only where the school has turned that on; the server refuses them otherwise.
  const guardianPapers = useFeature('acadGuardianDocuments')
  const may = recordSees(persona)
  const sees = { ...may, papers: may.papers && (persona !== 'parent' || guardianPapers) }
  const today = useSchoolToday()
  const year = useCurrentAcademicYear(schoolId).data
  const studentId = student.studentId

  const marks = useStudentAttendance({
    studentId,
    schoolId,
    startDate: year?.startDate?.slice(0, 10),
    endDate: today,
    // Without the year's first day the read would take in years the page does not speak of.
    enabled: sees.attendance && !!year?.startDate,
  })
  // The server hands a family the registers' staff notes too, so only staff read them.
  const periodMarks = useStudentClassAttendance({ studentId, schoolId, startDate: year?.startDate?.slice(0, 10), endDate: today, enabled: sees.attendance && !sees.family })
  // Anything but the list of marks is a read that failed, not a term without marks.
  const days = Array.isArray(marks.data) ? marks.data : undefined
  const cards = useResultCards({ studentId, schoolId, status: 'published' }, sees.grades)
  // A family has no read of the school's exams, so none is asked for.
  const exams = useYearExams(schoolId, year?.yearId ?? '', sees.grades && !sees.family)
  const periods = useGradingPeriods(schoolId, year?.yearId ?? '', sees.attendance && !sees.family)
  const period = periods.data?.find((p) => p.startDate.slice(0, 10) <= today && p.endDate.slice(0, 10) >= today)
  const invoices = useInvoices(sees.fees ? schoolId : '', { studentId })

  // A health reader whose medical fields were left out reads the line instead.
  const wantsAlert = writesAlert || sees.alert || (sees.health && !sees.family && isOmitted(student, 'medicalInfo'))
  const alert = useQuery({
    queryKey: ['students', 'health-alert', schoolId, studentId],
    queryFn: () => getHealthAlert(schoolId, studentId),
    enabled: wantsAlert,
  })

  // The next two exams this student's grade sits, soonest first.
  const upcoming = (exams.data?.items ?? [])
    .filter((e) => e.status !== 'draft' && e.startDate.slice(0, 10) >= today && (!e.gradeLevels || e.gradeLevels.includes(student.currentGradeLevel)))
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
    .slice(0, 2)
  const papersOf = useGradePapers(upcoming.map((e) => e.examId), schoolId, student.currentGradeLevel, sees.grades && !sees.family)
  const homework = useHomeworkDue(studentId, schoolId, year?.yearId ?? '', today, sees.grades)

  // What the server refuses this reader is closed to them, not a failed or an empty read.
  const open = { ...sees, attendance: sees.attendance && !isRefusal(marks.error), grades: sees.grades && !isRefusal(cards.error) }

  return {
    // The school the page is open in: the family read needs it, and not every record names one.
    schoolId,
    persona,
    sees: open,
    today,
    term: days ? term(days, Array.isArray(periodMarks.data) ? periodMarks.data : []) : null,
    marksFailed: marks.isError || (marks.data !== undefined && !days),
    lateFailed: periodMarks.isError && !periodMarks.data && !isRefusal(periodMarks.error),
    // Oldest first, so the last one is the latest.
    cards: [...(cards.data?.items ?? [])].sort((a, b) => (a.publishedAt ?? a.updatedAt).localeCompare(b.publishedAt ?? b.updatedAt)),
    cardsFailed: open.grades && cards.isError && !cards.data,
    cardsPending: open.grades && cards.isLoading,
    /** The first day of the grading period today is in, where the reader can be told. */
    periodStart: period?.startDate.slice(0, 10),
    /** The exam the latest results are for: a card carries no name of its own. */
    examName: (cardExamId: string) => exams.data?.items.find((e) => e.examId === cardExamId)?.examName,
    homework: homework.items,
    comingFailed: homework.failed || (exams.isError && !exams.data && !isRefusal(exams.error)),
    /** Without the terms the page cannot say which absences are this term's. */
    periodsFailed: periods.isError && !periods.data && !isRefusal(periods.error),
    upcoming: upcoming.map((e) => ({ ...e, papers: papersOf(e.examId) })),
    moneyFailed: sees.fees && !!invoices.error,
    money: sees.fees && invoices.data ? money(invoices.data.items, today) : null,
    alert: wantsAlert ? alert.data ?? null : null,
    // A server without the read yet answers 404: there is no line to try again for.
    alertFailed: wantsAlert && alert.isError && readApiError(alert.error).status !== 404,
    writesAlert,
    alertLoading: wantsAlert && alert.isPending,
  }
}

export type StudentRecordData = ReturnType<typeof useStudentRecord>
