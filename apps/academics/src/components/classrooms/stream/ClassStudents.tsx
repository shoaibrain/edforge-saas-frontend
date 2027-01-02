/**
 * Beside the stream: the class's faces and who is away today. On the phone it
 * is one card above the stream that opens the class list. Attendance shows only
 * for the classroom that takes the daily register.
 */

import { ChevronRight } from 'lucide-react'
import { schoolToday } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import { Avatar, ErrorState, cn } from '@edforge/ui'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { usePermission } from '@edforge/abac'
import { useFeature } from '@edforge/api-client/features'
import { useSectionRoster } from '../../../hooks/useSections'
import { useSectionAttendanceRecords } from '../../../hooks/useSectionAttendance'
import { railHeading, railMore } from './rail'

const AWAY = new Set(['absent', 'excused'])
const PHONE_FACES = 5

export function useClassDay(section: SectionResponseDto, schoolId: string) {
  const on = useFeature('acadClassroomStream')
  const roster = useSectionRoster({ sectionId: section.sectionId, schoolId, enabled: on })
  // The server refuses the register to a reader without it (the counselor).
  const mayRead = usePermission('view', 'attendance', schoolId)
  const register = section.keepsDailyRegister === true && mayRead
  const marks = useSectionAttendanceRecords({ sectionId: section.sectionId, schoolId, date: schoolToday(), enabled: on && register })
  const students = roster.data?.students ?? []
  const records = marks.data ?? []
  const away = new Set(records.filter((r) => AWAY.has(r.status)).map((r) => r.studentId))
  return {
    students,
    register,
    records,
    away,
    // Counted from marks: a student nobody has marked is neither here nor away.
    here: records.length - away.size,
    // Nothing is said while the marks are unread or unreadable.
    failed: roster.isError || (register && marks.isError),
    retry: () => {
      void roster.refetch()
      if (register) void marks.refetch()
    },
    state: !register || !marks.isSuccess ? null : records.length === 0 ? ('notTaken' as const) : ('taken' as const),
  }
}

export function ClassStudents({ section, schoolId, onOpen, compact = false }: { section: SectionResponseDto; schoolId: string; onOpen: () => void; compact?: boolean }) {
  const { t, i18n } = useTranslation('portal')
  const { students, away, here, state, failed, retry } = useClassDay(section, schoolId)
  const count = section.currentEnrollment
  const names = new Intl.ListFormat(i18n.language, { type: 'conjunction' }).format(students.filter((s) => away.has(s.studentId)).map((s) => s.studentName ?? ''))
  const said =
    state === null ? null : state === 'notTaken' ? t('classroom.day.notTaken') : away.size === 0 ? (here === students.length ? t('classroom.day.allHere') : t('classroom.day.here', { here })) : t('classroom.day.away', { count: away.size, here, names })
  const title = t('classroom.students', { count })
  const taken = state === 'taken'

  if (compact) {
    return (
      <>
        {failed && <ErrorState size="inline" className="md:hidden" onRetry={retry} />}
        <a
          href="?tab=people"
          onClick={(e) => {
            e.preventDefault()
            onOpen()
          }}
          className="flex min-h-14 w-full items-center gap-3 rounded-[12px] bg-[rgb(var(--background-secondary))] px-3.5 py-3 text-start text-inherit no-underline md:hidden"
        >
          <span className="flex shrink-0 gap-1" aria-hidden="true">
            {students.slice(0, PHONE_FACES).map((s) => (
              <Avatar key={s.studentId} size="xs" name={s.studentName} decorative />
            ))}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-phone-footnote leading-4.5 font-semibold text-[rgb(var(--text-primary))]">{taken ? `${title} · ${t('classroom.day.hereShort', { here })}` : title}</span>
            {said && <span className="block text-xs leading-4 text-[rgb(var(--text-secondary))]">{taken && away.size > 0 ? t('classroom.day.awayShort', { names }) : said}</span>}
          </span>
          <ChevronRight className="size-4.5 shrink-0" aria-hidden="true" />
        </a>
      </>
    )
  }

  return (
    <section aria-label={title} className="hidden md:block">
      <h2 className={railHeading}>{title}</h2>
      {failed && <ErrorState size="inline" onRetry={retry} />}
      {said && <p className="m-0 -mt-2.5 mb-3 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{said}</p>}
      <ul className="m-0 grid list-none grid-cols-6 justify-items-center gap-x-1.5 gap-y-2 p-0">
        {students.map((s) => (
          <li key={s.studentId}>
            <Avatar size="sm" name={s.studentName} className={cn(away.has(s.studentId) && 'opacity-35 shadow-[0_0_0_2px_rgb(var(--background-primary)),0_0_0_3.5px_rgb(var(--state-danger-mark))]')} />
          </li>
        ))}
      </ul>
      <a
        href="?tab=people"
        onClick={(e) => {
          e.preventDefault()
          onOpen()
        }}
        className={railMore}
      >
        {t('classroom.classList')}
        <ChevronRight className="size-4.5" aria-hidden="true" />
      </a>
    </section>
  )
}
