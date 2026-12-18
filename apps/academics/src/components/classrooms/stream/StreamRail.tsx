import { ChevronRight } from 'lucide-react'
import { Avatar, cn, focusRing } from '@edforge/ui'
import { useAcademicsI18n } from '../../../lib/i18n'
import { weekCounts } from '../../../lib/classroom-stream'
import type { ClassroomStream } from './useClassroomStream'
import { CARD } from './StreamView'

const LINK = cn('inline-flex min-h-9 items-center gap-1 rounded-lg text-sm font-semibold text-tint-ink', focusRing)
const RAIL_TITLE = 'm-0 text-base font-semibold text-text-primary'

function listNames(names: string[], and: string) {
  if (names.length <= 1) return names.join('')
  return `${names.slice(0, -1).join(', ')} ${and} ${names[names.length - 1]}`
}

export function StaffRail({ stream, classTeacher, onClassList }: { stream: ClassroomStream; classTeacher: string | null; onClassList: () => void }) {
  const { t, formatNumber } = useAcademicsI18n()
  const reg = stream.todayRegister
  const away = new Set(reg?.away.map((a) => a.studentId) ?? [])
  const teachers = weekCounts(stream.subjects)
  const shown = reg?.away.slice(0, 2).map((a) => a.name) ?? []
  return (
    <aside className="flex flex-col gap-7" data-rail="">
      <section aria-labelledby="rail-students" className="flex flex-col gap-3">
        <h2 id="rail-students" className={RAIL_TITLE}>
          {t('classrooms.stream.rail.students', { count: stream.roster.length, n: formatNumber(stream.roster.length) })}
        </h2>
        {!reg && stream.day && <p className="m-0 text-sm leading-5 text-text-secondary">{t('classrooms.stream.attendance.notTaken')}</p>}
        {reg && (
          <p className="m-0 text-sm leading-5 text-text-secondary">
            {t('classrooms.stream.rail.here', { count: reg.present, n: formatNumber(reg.present) })}{' '}
            {shown.length > 0 &&
              (reg.away.length > shown.length
                ? t('classrooms.stream.rail.awayMore', { names: shown.join(', '), count: reg.away.length - shown.length, n: formatNumber(reg.away.length - shown.length) })
                : t('classrooms.stream.rail.away', { names: listNames(shown, t('classrooms.stream.and')), count: shown.length }))}
          </p>
        )}
        <ul className="m-0 grid list-none grid-cols-6 gap-2 p-0 phone:hidden">
          {stream.roster.map((s) => (
            <li key={s.studentId} title={s.studentName}>
              <Avatar size="sm" name={s.studentName} personId={s.studentId} personKind="student" className={cn(away.has(s.studentId) && 'ring-2 ring-state-danger-mark')} />
            </li>
          ))}
        </ul>
        <button type="button" onClick={onClassList} className={LINK}>
          {t('classrooms.stream.rail.classList')}
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </section>
      {teachers.length > 0 && (
        <section aria-labelledby="rail-teachers" className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-2">
            <h2 id="rail-teachers" className={RAIL_TITLE}>
              {t('classrooms.stream.rail.teachers')}
            </h2>
            <span className="text-xs text-text-secondary">{t('classrooms.stream.rail.perWeek')}</span>
          </div>
          <ul className="m-0 list-none p-0">
            {teachers.map((r) => (
              <li key={r.subject.sectionId} className="flex items-center gap-3 border-b border-separator py-2 last:border-b-0">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-text-primary">{r.subject.subject}</span>
                  <span className="block truncate text-xs text-text-secondary">
                    {r.subject.teacher
                      ? r.subject.teacher === classTeacher
                        ? t('classrooms.stream.rail.isClassTeacher', { name: r.subject.teacher })
                        : r.subject.teacher
                      : t('classrooms.stream.rail.noTeacher')}
                  </span>
                </span>
                <span className="text-sm tabular-nums text-text-secondary">{formatNumber(r.total)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </aside>
  )
}

export function FamilyRail({ stream, childName, classLabel, onProgress }: { stream: ClassroomStream; childName: string | null; classLabel: string; onProgress: () => void }) {
  const { t, formatNumber } = useAcademicsI18n()
  if (!childName) return null
  const own = stream.ownToday
  const away = own && (own.status === 'absent' || own.status === 'excused')
  const due = stream.comingUp.shown.filter((r) => r.kind === 'due').length
  return (
    <aside data-rail="">
      <section aria-labelledby="rail-child" className={cn(CARD, 'flex flex-col gap-3 p-4')}>
        <div>
          <h2 id="rail-child" className={RAIL_TITLE}>
            {childName}
          </h2>
          <p className="m-0 text-sm text-text-secondary">{classLabel}</p>
        </div>
        <dl className="m-0 grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1.5 text-sm">
          <dt className="text-text-secondary">{t('classrooms.stream.child.today')}</dt>
          <dd className="m-0 text-end font-medium text-text-primary">{own ? t(away ? 'classrooms.stream.child.away' : 'classrooms.stream.child.here') : t('classrooms.stream.child.notTaken')}</dd>
          <dt className="text-text-secondary">{t('classrooms.stream.child.due')}</dt>
          <dd className="m-0 text-end font-medium tabular-nums text-text-primary">{formatNumber(due)}</dd>
        </dl>
        <button type="button" onClick={onProgress} className={LINK}>
          {t('classrooms.stream.child.progress', { name: childName })}
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </section>
    </aside>
  )
}
