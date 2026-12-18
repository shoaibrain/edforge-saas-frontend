/**
 * "Attendance today" on the overview (AC-15): one line that says how many
 * classes are marked and who is still waiting, then the Register, every
 * grade with its sections, a waiting class carrying its Remind. A large
 * school gets the line and its two actions instead of the board.
 */
import { Bell } from 'lucide-react'
import { Button, Figure, Register, useIsPhone, useKitText, type RegisterCell, type RegisterColumn, type RegisterRow } from '@edforge/ui'
import { localDigits } from '@edforge/date-utils'
import { useAcademicsI18n } from '../../lib/i18n'
import { gradeRank, gradeWord, sectionLetter, type ClassRow } from '../school/classes/classes-model'

const k = (key: string) => `moduleOverview.today.attendance.${key}`

/** Above this many classes the register is one line and its actions (the review's big state). */
export const BOARD_LIMIT = 30
const LOW = 0.9
const NAMED = 3

interface AttendanceTodayProps {
  rows: readonly ClassRow[]
  /** The day's overview answered and the school is open. */
  open: boolean
  /** The closed day's name, when the calendar gives one. */
  closedName?: string | null
  asOf: string | null
  canRemind: boolean
  reminded: ReadonlySet<string>
  onRemind: (rows: readonly ClassRow[]) => void
  onSeeWaiting: () => void
}

function Heading({ children }: { children: string }) {
  return <h2 className="m-0 mb-2 px-1 font-[family-name:var(--font-display)] text-lg font-semibold leading-6.5 text-[rgb(var(--text-primary))] [font-variation-settings:'wdth'_88]">{children}</h2>
}

export function AttendanceToday({ rows, open, closedName, asOf, canRemind, reminded, onRemind, onSeeWaiting }: AttendanceTodayProps) {
  const { t, i18n, formatNumber } = useAcademicsI18n()
  const lang = i18n.language
  const num = (n: number) => localDigits(formatNumber(n), lang)
  const digits = (s: string) => localDigits(s, lang)
  const phone = useIsPhone()
  const kit = useKitText()

  if (!open) {
    return (
      <section data-attendance-today="">
        <Heading>{t(k('title'))}</Heading>
        <p className="m-0 px-1 text-sm leading-5 text-[rgb(var(--text-secondary))]">{closedName ? t(k('noSchoolNamed'), { name: closedName }) : t(k('noSchool'))}</p>
      </section>
    )
  }

  const due = rows.filter((r) => r.today !== null)
  const waiting = due.filter((r) => r.today === 'notTaken')
  const remindable = (r: ClassRow) => canRemind && r.today === 'notTaken' && !!r.teacherId && !reminded.has(r.id)
  const named = (r: ClassRow) => (r.teacherName ? t(k('withTeacher'), { class: r.name, teacher: r.teacherName }) : r.name)
  const list = new Intl.ListFormat(lang, { style: 'long', type: 'conjunction' })
  const waitingText =
    waiting.length === 0
      ? ''
      : waiting.length > NAMED
        ? t(k('waitingMany'), { n: num(waiting.length) })
        : t(waiting.length === 1 ? k('waitingOne') : k('waitingNamed'), { list: list.format(waiting.map(named)) })
  const lead = (
    <>
      <Figure name="classroomsDue" value={due.length}>
        <Figure name="classesMarked" value={`${due.length - waiting.length}/${due.length}`}>
          {due.length === 0 ? (
            <span className="text-[rgb(var(--text-secondary))]">{kit.notMarked}</span>
          ) : (
            <b className="font-semibold text-[rgb(var(--text-primary))]">{t(k('count'), { marked: num(due.length - waiting.length), total: num(due.length) })}</b>
          )}
        </Figure>
      </Figure>
      {due.length > 0 && ` ${t(k('marked'))}`}
      {waitingText && ` ${waitingText}`}
      {asOf && (
        <>
          {' '}
          <span className="text-[0.8125rem] tabular-nums text-[rgb(var(--text-secondary))]">{t('classes.facts.asOf', { time: asOf })}</span>
        </>
      )}
    </>
  )

  if (rows.length > BOARD_LIMIT) {
    const left = waiting.filter(remindable)
    return (
      <section data-attendance-today="">
        <Heading>{t(k('title'))}</Heading>
        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-[rgb(var(--background-secondary))] px-5 py-4 shadow-raised">
          <p className="m-0 min-w-0 flex-1 text-sm leading-5 text-[rgb(var(--text-primary))]">{lead}</p>
          {left.length > 0 && (
            <Button variant="secondary" className="h-10 gap-2 rounded-full shadow-none" onClick={() => onRemind(left)}>
              <Bell aria-hidden="true" className="h-4 w-4" />
              {t(k('remindAll'), { n: num(left.length) })}
            </Button>
          )}
          {waiting.length > 0 && (
            <Button variant="ghost" className="h-10 rounded-full text-[rgb(var(--tint-ink))]" onClick={onSeeWaiting}>
              {t(k('seeThem'))}
            </Button>
          )}
        </div>
      </section>
    )
  }

  const letters = [...new Set(rows.map((r) => r.letter || 'A'))].sort()
  const columns: RegisterColumn[] = letters.map((l) => ({ key: l, label: t(k('section'), { letter: sectionLetter(l, lang) }), short: sectionLetter(l, lang) }))
  const byGrade = new Map<string, ClassRow[]>()
  for (const r of rows) {
    const key = r.grade || r.name
    byGrade.set(key, [...(byGrade.get(key) ?? []), r])
  }
  const cell = (r: ClassRow): RegisterCell => {
    const column = r.letter || 'A'
    if (r.today === 'notTaken') {
      return {
        column,
        waiting: t(k('notYet')),
        action: reminded.has(r.id) ? (
          <span className="text-sm font-medium text-[rgb(var(--text-secondary))]">{t(k('reminded'))}</span>
        ) : remindable(r) ? (
          <Button
            variant="ghost"
            className="h-8 px-1.5 text-sm font-semibold text-[rgb(var(--tint-ink))]"
            aria-label={t('classes.remindLabel', { name: r.teacherName ?? '', class: r.name })}
            onClick={() => onRemind([r])}
          >
            {t('classes.remind')}
          </Button>
        ) : undefined,
      }
    }
    if (r.today === 'taken' && r.present !== undefined && r.students > 0) {
      const low = r.present / r.students < LOW
      return { column, value: num(r.present), total: num(r.students), exception: low, note: low ? t(k('away'), { n: num(r.students - r.present) }) : undefined }
    }
    if (r.today === 'taken') return { column, value: t('classes.marked') }
    return { column, value: '—' }
  }
  const registerRows: RegisterRow[] = [...byGrade.entries()]
    .sort(([a], [b]) => gradeRank(a) - gradeRank(b))
    .map(([grade, sections]) => ({
      id: grade,
      label: sections[0]!.grade ? gradeWord(grade, t, digits) : sections[0]!.name,
      cells: sections.map(cell),
    }))

  const register = (
    <Register
      label={t(k('title'))}
      rowHeader={t('classes.grade.label')}
      columns={columns}
      rows={registerRows}
      layout={phone ? 'table' : 'board'}
      noCell={(c) => t(k('noSection'), { letter: String(c.short ?? c.key) })}
    />
  )
  return (
    <section data-attendance-today="">
      <Heading>{t(k('title'))}</Heading>
      <p className="m-0 mb-2.5 px-1 text-sm leading-5 text-[rgb(var(--text-primary))]">{lead}</p>
      {phone ? <div className="rounded-2xl bg-[rgb(var(--background-secondary))] px-4 pb-2 shadow-raised">{register}</div> : register}
    </section>
  )
}
