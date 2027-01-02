/**
 * The register in the stream, as it was marked: today's with a seat each in
 * class order and who is away, and the last three days it was taken as quiet
 * lines. Only for the classroom that takes the daily register.
 */

import { useNavigate } from '@tanstack/react-router'
import { UserCheck } from 'lucide-react'
import { useFeature } from '@edforge/api-client/features'
import { useSectionDays } from '@edforge/api-client/hooks'
import { addIsoDays, formatSchoolTime, schoolDayOf, schoolToday } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import { AbsenceList, AttendanceRegister, StreamEvent, StreamSystemEvent } from '@edforge/ui'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { useClassDay } from './ClassStudents'
import type { StreamExtra } from './useFamilyScoreCards'

const AWAY = new Set(['absent', 'excused'])
const PAST_DAYS = 3

type Status = 'present' | 'absent' | 'unmarked'
/** The register as drawn: here or away; a late student is here. */
const seat = (status: string | undefined): Status => (!status ? 'unmarked' : AWAY.has(status) ? 'absent' : 'present')

export function useTodayRegister(section: SectionResponseDto, schoolId: string): StreamExtra[] {
  const { t, i18n } = useTranslation('portal')
  const navigate = useNavigate()
  const { students, records, away, here, state } = useClassDay(section, schoolId)
  const on = useFeature('acadClassroomStream')
  const today = schoolToday()
  const range = useSectionDays(schoolId, section.sectionId, { from: addIsoDays(today, -14), to: addIsoDays(today, -1) }, { canRead: on && section.keepsDailyRegister === true })
  if (students.length === 0) return []

  const names = new Intl.ListFormat(i18n.language, { type: 'conjunction' })
  const past: StreamExtra[] = (range.data?.dates ?? []).slice(-PAST_DAYS).map(({ date, items }) => {
    const gone = items.filter((r) => AWAY.has(r.status))
    const present = items.length - gone.length
    const latest = items.reduce((at, r) => (r.createdAt > at ? r.createdAt : at), '')
    // A day marked later sits under its own day, with no time said.
    const sameDay = schoolDayOf(latest) === date
    const time = sameDay ? formatSchoolTime(latest, { language: i18n.language }) : ''
    const said = gone.length
      ? t('classroom.register.wasAway', { count: gone.length, names: names.format(gone.map((r) => r.studentName ?? students.find((s) => s.studentId === r.studentId)?.studentName ?? '')) })
      : items.length >= students.length
        ? t('classroom.register.everyone')
        : undefined
    const label = t('classroom.register.label', { here: present, count: items.length, away: gone.length })
    return {
      key: `register:${date}`,
      at: sameDay ? latest : `${date}T12:00:00Z`,
      node: (
        <StreamEvent key={`register:${date}`} timeLabel={time} quiet>
          <StreamSystemEvent
            icon={UserCheck}
            variant="strip"
            head={
              <>
                {t('classroom.register.head')} · <b>{t('classroom.register.of', { here: present, count: items.length })}</b> {t('classroom.register.here')}
              </>
            }
            detail={said}
            timeLabel={time}
            aside={<AttendanceRegister size="compact" label={label} seats={items.map((r) => ({ studentUniqueId: r.studentId, attendanceEventCategory: seat(r.status) }))} />}
          />
        </StreamEvent>
      ),
    }
  })
  if (state !== 'taken') return past

  const marked = new Map(records.map((r) => [r.studentId, r]))
  const at = records.reduce((latest, r) => (r.createdAt > latest ? r.createdAt : latest), '')
  const time = formatSchoolTime(at, { language: i18n.language })
  // Nothing written for an absence: it still needs someone to act, so it leads and opens the record.
  const unexplained = (studentId: string) => {
    const r = marked.get(studentId)
    return r?.status === 'absent' && !r.excuseReason && !r.notes
  }
  const absent = students.filter((s) => away.has(s.studentId)).sort((a, b) => Number(unexplained(b.studentId)) - Number(unexplained(a.studentId)))
  // Who marked it, where the server names them.
  const taker = records.map((r) => (r as { markedByName?: string }).markedByName).find((n) => n && !n.includes('@'))
  const label = t('classroom.register.label', { here, count: students.length, away: absent.length })
  // What the person who took it wrote; nothing says a family was told, which the server can't prove.
  const why = (studentId: string) => {
    const r = marked.get(studentId)
    const written = [r?.excuseReason, r?.notes].filter(Boolean).join(' · ')
    return written || t(r?.status === 'excused' ? 'classroom.register.excused' : unexplained(studentId) ? 'classroom.register.noWord' : 'classroom.register.absent')
  }

  return [
    ...past,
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
            detail={taker ? t('classroom.register.takenBy', { name: taker }) : undefined}
            timeLabel={time}
          >
            <AttendanceRegister
              label={label}
              seats={students.map((s) => ({ studentUniqueId: s.studentId, attendanceEventCategory: seat(marked.get(s.studentId)?.status) }))}
            />
            {absent.length > 0 && (
              <AbsenceList
                absences={absent.map((s) => ({
                  studentUniqueId: s.studentId,
                  name: s.studentName ?? '',
                  attendanceEventReason: why(s.studentId),
                  ...(unexplained(s.studentId) && {
                    tone: 'warning' as const,
                    action: {
                      label: t('classroom.register.openRecord'),
                      href: `/academics/students/${s.studentId}`,
                      onSelect: () => void navigate({ to: '/students/$studentId', params: { studentId: s.studentId } as never }),
                    },
                  }),
                }))}
              />
            )}
          </StreamSystemEvent>
        </StreamEvent>
      ),
    },
  ]
}
