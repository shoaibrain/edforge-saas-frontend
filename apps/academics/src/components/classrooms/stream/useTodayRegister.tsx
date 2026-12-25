/**
 * Today's register in the stream, as it was marked: a seat each in class order
 * and who is away. Only for the classroom that takes the daily register, and
 * only once it is taken.
 */

import { UserCheck } from 'lucide-react'
import { formatSchoolTime } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import { AbsenceList, AttendanceRegister, StreamEvent, StreamSystemEvent } from '@edforge/ui'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { useClassDay } from './ClassStudents'
import type { StreamExtra } from './useFamilyScoreCards'

export function useTodayRegister(section: SectionResponseDto, schoolId: string): StreamExtra[] {
  const { t, i18n } = useTranslation('portal')
  const { students, records, away, here, state } = useClassDay(section, schoolId)
  if (state !== 'taken' || students.length === 0) return []

  const marked = new Map(records.map((r) => [r.studentId, r]))
  const at = records.reduce((latest, r) => (r.createdAt > latest ? r.createdAt : latest), '')
  const time = formatSchoolTime(at, { language: i18n.language })
  const absent = students.filter((s) => away.has(s.studentId))
  const label = t('classroom.register.label', { here, count: students.length, away: absent.length })

  return [
    {
      key: 'register:today',
      at,
      node: (
        <StreamEvent key="register:today" timeLabel={time} quiet>
          <StreamSystemEvent
            icon={UserCheck}
            head={
              <>
                {t('classroom.register.head')} · <b>{t('classroom.register.of', { here, count: students.length })}</b> {t('classroom.register.here')}
              </>
            }
            timeLabel={time}
          >
            <AttendanceRegister
              label={label}
              seats={students.map((s) => {
                const status = marked.get(s.studentId)?.status
                return {
                  studentUniqueId: s.studentId,
                  attendanceEventCategory: !status ? 'unmarked' : away.has(s.studentId) ? 'absent' : status === 'late' ? 'late' : 'present',
                }
              })}
            />
            {absent.length > 0 && (
              <AbsenceList
                absences={absent.map((s) => ({
                  studentUniqueId: s.studentId,
                  name: s.studentName ?? '',
                  attendanceEventReason: marked.get(s.studentId)?.excuseReason || t(marked.get(s.studentId)?.status === 'excused' ? 'classroom.register.excused' : 'classroom.register.absent'),
                }))}
              />
            )}
          </StreamSystemEvent>
        </StreamEvent>
      ),
    },
  ]
}
