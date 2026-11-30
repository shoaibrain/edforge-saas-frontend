/**
 * Downloads a month's attendance report. The server picks the reporting
 * template by archetype (`format=auto`) and returns the file; a school
 * without one gets the plain CSV of the same figures. Shared by the desktop
 * and phone report screens.
 */
import { toast } from 'sonner'
import { isCode } from '@edforge/api-client/errors'
import { csvCell } from '@edforge/ui/csv'
import { getMonthlyAttendanceReport, parseApiError } from '../../../services/academics.service'
import { downloadCsv } from '../../../lib/school/classrooms'

type Translate = (key: string, values?: Record<string, unknown>) => string

/** 503s that mean the month can't be counted yet: say so and offer a retry, never show zeros. */
export const NOT_READY_CODES = ['MONTHLY_REPORT_INCOMPLETE', 'SCHOOL_CALENDAR_INCOMPLETE', 'ARCHETYPE_UNAVAILABLE']

export async function downloadMonthlyReport(schoolId: string, yearId: string, monthKey: string, t: Translate): Promise<void> {
  try {
    const withFile = await getMonthlyAttendanceReport(schoolId, yearId, monthKey, 'auto')
    if (withFile.file) {
      downloadCsv(withFile.file.content, withFile.file.fileName)
      return
    }
    const header = ['studentId', 'studentName', 'grade', 'present', 'absent', 'excused', 'schoolDays'].map((k) => t(`school.report.csv.${k}`))
    const lines = withFile.rows.map((r) => [r.studentId, r.studentName ?? '', r.gradeLevel ?? '', r.presentDays, r.absentDays, r.excusedDays, r.schoolDays].map(csvCell).join(','))
    downloadCsv([header.map(csvCell).join(','), ...lines].join('\n'), `attendance-${monthKey}.csv`)
  } catch (error) {
    toast.error(isCode(error, ...NOT_READY_CODES) ? t('school.report.incomplete') : parseApiError(error).message)
  }
}
