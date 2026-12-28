/**
 * The Classes quick look (design v2 `classes/list`, the kit's QuickLookCard):
 * the room and homeroom teacher, today's attendance, this week's bars and the
 * size against the room. "Open class" is always first in the foot, so a class
 * can be opened from its card whatever else it needs; after it comes the one
 * next step: "Choose a homeroom teacher" when there is none, "Remind {first
 * name}" while attendance isn't in. The counselor sees the room, the teacher
 * and the size only.
 *
 * Under To fix, a class with a student enrolled in another grade shows that
 * student instead (R-4). There a phone shows the same look in a bottom sheet
 * (state `fix-look`), where the table has no room for a card beside it.
 *
 * This week reads the class's own register one school day at a time, only
 * for the class that is open (never once per row).
 */
import type { ReactNode } from 'react'
import { useQueries } from '@tanstack/react-query'
import { Bell, Check, Clock, UserPlus } from 'lucide-react'
import { Avatar, Button, QuickLookCard, Sheet, useSheetNavigation } from '@edforge/ui'
import { useAcademicsI18n } from '../../../lib/i18n'
import { useWeekend } from '../../../hooks/useSchoolDays'
import { atSchool } from '../../../lib/school/attendance'
import { getSectionAttendanceByDate } from '../../../services/academics.service'
import { sectionAttendanceKeys } from '../../../hooks/useSectionAttendance'
import { gradeWord, nearlyFull, overCapacity, type ClassRow } from './classes-model'
import type { GradeMismatch } from './useClasses'

export interface ClassQuickLookProps {
  row: ClassRow
  schoolId: string
  today: string
  weekday: number
  num: (n: number) => string
  digits: (s: string) => string
  asOf: string | null
  counselor: boolean
  canRemind: boolean
  /** The time the teacher was reminded today, once Remind has gone. */
  remindedAt?: string
  /** The student this class is under To fix for, when To fix is the preset. */
  mismatch?: GradeMismatch
  /** The two answers to a mismatch, when this person may give them. */
  onFixGrade?: () => void
  onMoveGrade?: () => void
  /** "Choose a homeroom teacher", when this person may change the class. */
  onChoose?: () => void
  onRemind: () => void
  /** `replace`: the class page takes the place of the sheet's own history entry. */
  onOpenClass: (replace: boolean) => void
  onClose: () => void
  /** On a phone: the look is a bottom sheet, and it keeps what it showed while it slides away. */
  sheet?: { open: boolean }
}

function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

interface FrameProps {
  recordId: string
  row: ClassRow
  sub: string
  sheet?: { open: boolean }
  /** The one next step, after Open class. */
  next?: ReactNode
  onOpenClass: (replace: boolean) => void
  onClose: () => void
  children: ReactNode
}

/** The card beside the table, or the phone's sheet. */
function LookFrame({ recordId, row, sub, sheet, next, onOpenClass, onClose, children }: FrameProps) {
  const { t } = useAcademicsI18n()
  if (!sheet)
    return (
      <QuickLookCard recordId={recordId} title={row.name} sub={sub} onClose={onClose} record={{ label: t('classes.ql.open'), onOpen: () => onOpenClass(false) }} actions={next}>
        {children}
      </QuickLookCard>
    )
  return (
    <Sheet open={sheet.open} onClose={onClose} title={row.name} description={sub} closeLabel={t('common:close')} closeOnBack>
      {children}
      <div className="mt-5 flex flex-wrap gap-2">
        <OpenFromSheet label={t('classes.ql.open')} onOpenClass={onOpenClass} />
        {next}
      </div>
    </Sheet>
  )
}

/** Inside the sheet, so Back from the class returns to the list and not to the sheet's entry. */
function OpenFromSheet({ label, onOpenClass }: { label: string; onOpenClass: (replace: boolean) => void }) {
  const nav = useSheetNavigation()
  return (
    <Button
      variant="gray"
      onClick={() => {
        nav.closeForNavigation()
        onOpenClass(nav.replace)
      }}
    >
      {label}
    </Button>
  )
}

const H3 = 'm-0 text-phone-footnote font-semibold leading-4.5 text-text-secondary'

export function ClassQuickLook({ row, schoolId, today, weekday, num, digits, asOf, counselor, canRemind, remindedAt, mismatch, onFixGrade, onMoveGrade, onChoose, onRemind, onOpenClass, onClose, sheet }: ClassQuickLookProps) {
  const { t, i18n } = useAcademicsI18n()
  const readsWeek = !counselor && !mismatch && (!sheet || sheet.open)
  const { weekend, isLoading: weekLoading } = useWeekend(schoolId, readsWeek)
  const days = weekLoading ? [] : Array.from({ length: weekday + 1 }, (_, i) => ({ day: addDays(today, i - weekday), dow: i })).filter((d) => !weekend.includes(d.dow))
  const week = useQueries({
    queries: days.map(({ day }) => ({
      queryKey: sectionAttendanceKeys.records(row.id, schoolId, day),
      queryFn: async () => (await getSectionAttendanceByDate(row.id, schoolId, day)).items,
      enabled: readsWeek && !!schoolId,
      staleTime: 60 * 1000,
    })),
  })
  const bars = days
    .map((d, i) => {
      const records = week[i]?.data
      const tally = records ? atSchool(records) : null
      return { ...d, rate: tally?.rate ?? null }
    })
    .filter((d) => d.rate !== null)

  const sub = [row.room, row.teacherName ? t('classes.ql.homeroom', { name: row.teacherName }) : t('classes.ql.noTeacherYet')].filter(Boolean).join(' · ')

  const frame = { row, sub, sheet, onOpenClass, onClose }
  const choose = !counselor && !row.teacherName && onChoose && (
    <Button onClick={onChoose}>
      <UserPlus className="h-4 w-4" aria-hidden="true" />
      {t('classes.ql.choose')}
    </Button>
  )

  if (mismatch) {
    const enrolled = gradeWord(mismatch.enrolledGrade, t, digits)
    const own = gradeWord(row.grade, t, digits)
    return (
      <LookFrame {...frame} recordId={`${row.id}:${mismatch.studentId}`} next={choose}>
        <div className="flex flex-col gap-2">
          <h3 className={H3}>{t('classes.ql.mismatch')}</h3>
          <div className="flex items-center gap-3">
            <Avatar name={mismatch.name} personId={mismatch.studentId} personKind="student" size="sm" decorative className="flex-none" />
            <span className="min-w-0 flex-1 text-phone-footnote leading-4.5">
              <b className="font-semibold text-text-primary">{mismatch.name}</b>
              {mismatch.number && (
                <>
                  <br />
                  <span className="tabular-nums text-text-secondary">{t('classes.ql.studentId', { number: mismatch.number })}</span>
                </>
              )}
            </span>
          </div>
          <p className="m-0 text-phone-footnote leading-4.5 text-text-primary">{t('classes.ql.mismatchBody', { enrolled, class: row.name, grade: own })}</p>
        </div>
        {(onFixGrade || onMoveGrade) && (
          <div className="mt-4 flex flex-col items-start gap-2">
            {onFixGrade && (
              <Button variant="gray" onClick={onFixGrade}>
                {t('classes.ql.changeGrade', { grade: own })}
              </Button>
            )}
            {onMoveGrade && (
              <Button variant="plain" onClick={onMoveGrade}>
                {t('classes.ql.moveGrade', { grade: enrolled })}
              </Button>
            )}
          </div>
        )}
      </LookFrame>
    )
  }

  const full = nearlyFull(row.students, row.capacity)
  const first = row.teacherName?.split(' ')[0] ?? ''
  const next = counselor ? null : choose ? (
    choose
  ) : row.today === 'notTaken' && canRemind && row.teacherId && remindedAt ? (
    <Button variant="gray" disabled>
      <Check className="h-4 w-4" aria-hidden="true" />
      {t('classes.ql.remindedAt', { time: remindedAt })}
    </Button>
  ) : row.today === 'notTaken' && canRemind && row.teacherId ? (
    <Button variant="filled" onClick={onRemind}>
      <Bell className="h-4 w-4" aria-hidden="true" />
      {t('classes.ql.remindTeacher', { name: first })}
    </Button>
  ) : null

  return (
    <LookFrame {...frame} recordId={row.id} next={next}>
      <div className="flex flex-col gap-4">
        {!counselor && row.today === 'taken' && row.present !== undefined && (
          <p className="m-0 text-sm leading-5.5 tabular-nums text-text-secondary">
            <b className="font-semibold text-text-primary">{t('classes.present', { present: num(row.present), total: num(row.students) })}</b> {t('classes.ql.presentToday')}
            {asOf && <span className="text-phone-footnote"> · {t('classes.facts.asOf', { time: asOf })}</span>}
          </p>
        )}
        {!counselor && row.noneDue && <p className="m-0 text-sm leading-5.5 text-text-secondary">{t('classes.noneToday')}</p>}
        {!counselor && row.today === 'notTaken' && (
          <div role="status" className="flex items-start gap-3 rounded-xl bg-state-warning-bg px-3.5 py-3 text-sm leading-5 text-state-warning-fg">
            <Clock className="mt-0.5 h-4 w-4 flex-none" aria-hidden="true" />
            <span className="flex-1">{t('classes.ql.notIn')}</span>
          </div>
        )}
        {!counselor && bars.length > 0 && (
          <div className="flex flex-col gap-2">
            <h3 className={H3}>{t('classes.ql.week')}</h3>
            {bars.map((b) => (
              <div key={b.day} className="flex items-center gap-3 text-phone-footnote leading-4.5">
                <span className="w-10 text-text-primary">{new Intl.DateTimeFormat(i18n.language, { weekday: 'short', timeZone: 'UTC' }).format(new Date(`${b.day}T00:00:00Z`))}</span>
                <span className="h-2 flex-1 overflow-hidden rounded-full bg-track" aria-hidden="true">
                  <i className="block h-full origin-left rounded-full bg-text-secondary" style={{ transform: `scaleX(${(b.rate ?? 0) / 100})` }} />
                </span>
                <span className="w-10 text-end tabular-nums text-text-primary">{num(Math.round(b.rate ?? 0))}%</span>
              </div>
            ))}
          </div>
        )}
        <div className="flex flex-col gap-1">
          <h3 className={H3}>{t('classes.ql.size')}</h3>
          <p className="m-0 text-phone-footnote leading-4.5 text-text-primary">
            {row.capacity
              ? t('classes.ql.sizeLine', { students: num(row.students), capacity: num(row.capacity) })
              : t('classes.ql.sizeNoCapacity', { count: row.students, value: num(row.students) })}
            {full && <> {t('classes.ql.nearlyFull')}</>}
            {overCapacity(row.students, row.capacity) && <> {t('classes.ql.overCapacity')}</>}
          </p>
        </div>
      </div>
    </LookFrame>
  )
}
