/** "Print report card": the latest published card in the print window every desk uses. */
import { toast } from 'sonner'
import type { ResultCardResponseDto } from '@aibrains/shared-types'
import { useExam } from '../../../hooks/useExams'
import { useSchoolProfile } from '../../../hooks/useSchool'
import { useReportCardLetterhead } from '../../../hooks/useReportCardLetterhead'
import { useAcademicsI18n } from '../../../lib/i18n'
import { openReportCardPrint, reportCardPrintOptions } from '../../exams/ReportCardPrint'

export function usePrintReportCard(card: ResultCardResponseDto | undefined, schoolId: string): (() => void) | undefined {
  const { t, formatDate, locale } = useAcademicsI18n()
  const exam = useExam(card?.examId ?? '', schoolId, !!card)
  const school = useSchoolProfile(schoolId, !!card)
  const letterhead = useReportCardLetterhead(schoolId, !!card)
  if (!card || !exam.data) return undefined
  return () => {
    const ok = openReportCardPrint(card, exam.data, school.data?.name, reportCardPrintOptions(t, exam.data, { printedOn: formatDate(new Date()), lang: locale, letterhead }))
    if (!ok) toast.error(t('studentRecord.printBlocked'))
  }
}
