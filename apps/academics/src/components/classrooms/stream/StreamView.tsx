import type { ReactNode } from 'react'
import { BookOpen, ChevronRight, ClipboardCheck, FileText, Paperclip } from 'lucide-react'
import { Avatar, Button, cn, focusRing } from '@edforge/ui'
import { formatSchoolTime, localDigits, periodClockLabel } from '@edforge/date-utils'
import { useAcademicsI18n } from '../../../lib/i18n'
import type { ComingUp, DayRegister } from '../../../lib/classroom-stream'
import type { ClassroomStream, ClassStreamEvent, StreamHomework, StreamRoutine } from './useClassroomStream'
import { useDayWords } from './streamText'

export const CARD = 'rounded-2xl bg-background-secondary shadow-raised dark:shadow-none dark:ring-[0.5px] dark:ring-separator'
const TIME_COL = 'grid grid-cols-[4rem_minmax(0,1fr)] gap-x-4 phone:grid-cols-[minmax(0,1fr)]'

export interface StreamViewProps {
  stream: ClassroomStream
  classLabel: string
  family: boolean
  childName: string | null
  canPost: boolean
  canTake: boolean
  onNewHomework: () => void
  onTake: () => void
  onOpenItem: (itemId: string) => void
  onEarlier: () => void
}

export function StreamView(p: StreamViewProps) {
  const { t } = useAcademicsI18n()
  const words = useDayWords()
  const s = p.stream
  const todayGroup = s.days.find((d) => d.date === s.today)
  const earlier = s.days.filter((d) => d.date !== s.today)
  const nothing = s.homeworkCount === 0 && s.registers.length === 0
  const owesToday = !p.family && p.canTake && !s.todayRegister && !!s.day
  return (
    <div className="flex min-w-0 flex-col gap-6" data-stream="">
      {p.canPost && <Composer classLabel={p.classLabel} onNewHomework={p.onNewHomework} />}
      {s.comingUp.shown.length > 0 && <ComingUpList rows={s.comingUp.shown} also={s.comingUp.also} month={words.month(s.today)} onOpenItem={p.onOpenItem} />}
      <DayGroup date={s.today} today>
        <NowLine nowMin={s.nowMin} />
        {owesToday && <TodoLine onTake={p.onTake} />}
        {p.family && s.ownToday && p.childName && <FamilyToday name={p.childName} status={s.ownToday.status} />}
        {todayGroup?.events.map((e) => <StreamItem key={e.key} event={e} roster={s.roster} timeZone={s.timeZone} onOpenItem={p.onOpenItem} />)}
        {nothing && <p className="m-0 text-sm leading-5 text-text-secondary ms-20 phone:ms-0">{t(p.canPost ? 'classrooms.stream.firstRun.staff' : 'classrooms.stream.firstRun.read')}</p>}
      </DayGroup>
      {earlier.map((g) => (
        <DayGroup key={g.date} date={g.date}>
          {g.events.map((e) => (
            <StreamItem key={e.key} event={e} roster={s.roster} timeZone={s.timeZone} onOpenItem={p.onOpenItem} quiet />
          ))}
        </DayGroup>
      ))}
      <div className="ms-20 phone:ms-0">
        <Button variant="secondary" onClick={p.onEarlier}>
          {t('classrooms.stream.earlier', { month: words.month(s.windowFrom) })}
        </Button>
      </div>
    </div>
  )
}

function Composer({ classLabel, onNewHomework }: { classLabel: string; onNewHomework: () => void }) {
  const { t } = useAcademicsI18n()
  return (
    <div className={cn(CARD, 'flex flex-col gap-3 p-4 ms-20 phone:ms-0')} data-composer="">
      <button type="button" onClick={onNewHomework} className={cn('min-h-11 rounded-xl bg-background-tertiary px-4 text-start text-sm text-text-secondary', focusRing)}>
        {t('classrooms.stream.composer.field', { name: classLabel })}
      </button>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={onNewHomework} className={cn('inline-flex min-h-9 items-center gap-1.5 rounded-full bg-tint-soft px-3 text-sm font-semibold text-tint-ink', focusRing)}>
          <BookOpen className="h-4 w-4" aria-hidden="true" />
          {t('classrooms.stream.composer.homework')}
        </button>
      </div>
    </div>
  )
}

function ComingUpList({ rows, also, month, onOpenItem }: { rows: ComingUp[]; also: ComingUp | null; month: string; onOpenItem: (id: string) => void }) {
  const { t } = useAcademicsI18n()
  const words = useDayWords()
  return (
    <section aria-labelledby="stream-coming-up" className="ms-20 flex flex-col gap-2 phone:ms-0">
      <h2 id="stream-coming-up" className="m-0 text-base font-semibold text-text-primary">
        {t('classrooms.stream.comingUp.title', { month })}
      </h2>
      <ul className={cn(CARD, 'm-0 list-none p-0')}>
        {rows.map((r) => {
          const body = (
            <>
              <span className="flex h-12 w-16 flex-none flex-col items-center justify-center rounded-xl bg-background-tertiary">
                <span className="text-lg font-semibold leading-5 tabular-nums text-text-primary">{words.date(r.date)}</span>
                <span className="text-xs leading-4 text-text-secondary">{words.weekday(r.date, 'short')}</span>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-text-primary">{r.kind === 'holiday' ? r.title || t('classrooms.stream.comingUp.noSchool') : r.title}</span>
                <span className="block truncate text-xs text-text-secondary">{t(`classrooms.stream.comingUp.${r.kind}`)}</span>
              </span>
            </>
          )
          return (
            <li key={`${r.kind}-${r.ref}`} className="border-b border-separator last:border-b-0">
              {r.kind === 'due' ? (
                <button type="button" onClick={() => onOpenItem(r.ref)} className={cn('flex w-full items-center gap-3 px-3 py-2.5 text-start', focusRing)}>
                  {body}
                  <ChevronRight className="h-4 w-4 flex-none text-text-tertiary" aria-hidden="true" />
                </button>
              ) : (
                <div className="flex items-center gap-3 px-3 py-2.5">{body}</div>
              )}
            </li>
          )
        })}
      </ul>
      {also && <p className="m-0 text-sm text-text-secondary">{t('classrooms.stream.comingUp.also', { name: also.title || t('classrooms.stream.comingUp.noSchool'), day: words.dayMonth(also.date) })}</p>}
    </section>
  )
}

function DayGroup({ date, today = false, children }: { date: string; today?: boolean; children: ReactNode }) {
  const { t } = useAcademicsI18n()
  const words = useDayWords()
  return (
    <section aria-label={words.dayMonth(date)} className="flex flex-col gap-3" data-day={date}>
      <h2 className="m-0 ms-20 text-base font-semibold text-text-primary phone:ms-0">
        {today ? <span className="me-2">{t('classrooms.stream.today')}</span> : null}
        <span className={today ? 'font-normal text-text-secondary' : undefined}>
          {words.weekday(date)} {words.dayMonth(date)}
        </span>
      </h2>
      {children}
    </section>
  )
}

function NowLine({ nowMin }: { nowMin: number }) {
  const { i18n } = useAcademicsI18n()
  const clock = `${Math.floor(nowMin / 60)}:${String(nowMin % 60).padStart(2, '0')}`
  return (
    <div className={cn(TIME_COL, 'items-center')} data-now-line="">
      <span className="text-xs font-semibold tabular-nums text-state-danger-fg phone:hidden">{periodClockLabel(clock, i18n.language)}</span>
      <span aria-hidden="true" className="h-0.5 rounded-full bg-state-danger-mark" />
    </div>
  )
}

function TodoLine({ onTake }: { onTake: () => void }) {
  const { t } = useAcademicsI18n()
  return (
    <div className={TIME_COL}>
      <span className="phone:hidden" />
      <div className="flex flex-wrap items-center gap-3 rounded-xl bg-background-tertiary px-4 py-3">
        <ClipboardCheck className="h-4 w-4 flex-none text-state-warning-fg" aria-hidden="true" />
        <span className="flex-1 text-sm text-text-primary">{t('classrooms.stream.attendance.notTaken')}</span>
        <Button size="sm" variant="secondary" onClick={onTake}>
          {t('classrooms.stream.attendance.take')}
        </Button>
      </div>
    </div>
  )
}

function FamilyToday({ name, status }: { name: string; status: string }) {
  const { t } = useAcademicsI18n()
  const away = status === 'absent' || status === 'excused'
  const late = status === 'late' || status === 'tardy'
  return (
    <div className={TIME_COL}>
      <span className="phone:hidden" />
      <p className="m-0 flex items-center gap-2 text-sm text-text-primary">
        <span aria-hidden="true" className={cn('h-2.5 w-2.5 rounded-full', away ? 'bg-state-danger-mark' : late ? 'bg-state-warning-mark' : 'bg-tint')} />
        {t(away ? 'classrooms.stream.family.away' : late ? 'classrooms.stream.family.late' : 'classrooms.stream.family.here', { name })}
      </p>
    </div>
  )
}

function StreamItem({ event, roster, timeZone, onOpenItem, quiet = false }: { event: ClassStreamEvent; roster: ClassroomStream['roster']; timeZone?: string; onOpenItem: (id: string) => void; quiet?: boolean }) {
  const { i18n } = useAcademicsI18n()
  const time = formatSchoolTime(event.at, { timeZone, language: i18n.language })
  return (
    <div className={TIME_COL} data-event={event.kind}>
      <span className="pt-3 text-xs tabular-nums text-text-secondary phone:hidden">{time}</span>
      {event.kind === 'homework' ? (
        <HomeworkCard item={event.item} onOpen={() => onOpenItem(event.item.itemId)} />
      ) : event.kind === 'attendance' ? (
        <AttendanceLine register={event.register} roster={roster} quiet={quiet} />
      ) : (
        <RoutineCard routine={event.exam} />
      )}
    </div>
  )
}

function fileSize(bytes: number | undefined, lang: string) {
  if (!bytes) return ''
  return localDigits(bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`, lang)
}

function HomeworkCard({ item, onOpen }: { item: StreamHomework; onOpen: () => void }) {
  const { t, i18n } = useAcademicsI18n()
  const words = useDayWords()
  return (
    <article className={cn(CARD, 'flex flex-col gap-2 p-4')}>
      <header className="flex items-center gap-3">
        {item.author ? <Avatar size="sm" name={item.author} personKind="user" /> : <FileText className="h-5 w-5 text-text-secondary" aria-hidden="true" />}
        <span className="min-w-0 flex-1">
          {item.author && <span className="block truncate text-sm font-semibold text-text-primary">{item.author}</span>}
          <span className="block truncate text-xs text-text-secondary">{t(`classrooms.stream.kind.${item.type}`)}</span>
        </span>
      </header>
      <button type="button" onClick={onOpen} className={cn('rounded-lg text-start', focusRing)}>
        <span className="block text-base font-semibold text-text-primary">{item.title}</span>
        {item.description && <span className="mt-0.5 line-clamp-3 block text-sm leading-5 text-text-secondary">{item.description}</span>}
      </button>
      {item.dueDate && <p className="m-0 text-sm font-medium text-text-primary">{t('classrooms.stream.due', { day: `${words.weekday(item.dueDate)} ${words.dayMonth(item.dueDate)}` })}</p>}
      {item.attachments.length > 0 && (
        <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
          {item.attachments.map((a) => (
            <li key={a.attachmentId} className="inline-flex min-h-9 items-center gap-2 rounded-lg bg-background-tertiary px-3 text-sm text-text-primary">
              <Paperclip className="h-4 w-4 text-text-secondary" aria-hidden="true" />
              <span className="max-w-60 truncate">{a.fileName}</span>
              {a.fileSize ? <span className="text-xs text-text-secondary">{fileSize(a.fileSize, i18n.language)}</span> : null}
            </li>
          ))}
        </ul>
      )}
    </article>
  )
}

function AttendanceLine({ register, roster, quiet }: { register: DayRegister; roster: ClassroomStream['roster']; quiet: boolean }) {
  const { t, formatNumber } = useAcademicsI18n()
  const away = new Set(register.away.map((a) => a.studentId))
  const order = roster.length ? roster.map((r) => r.studentId) : [...away]
  const dots = (
    <span aria-hidden="true" className="flex flex-wrap gap-1">
      {order.map((id) => (
        <i key={id} className={cn('h-2 w-2 rounded-full', away.has(id) ? 'bg-background-secondary ring-[1.5px] ring-state-danger-mark' : 'bg-state-neutral-mark')} />
      ))}
    </span>
  )
  const head = (
    <span className="text-sm text-text-primary">
      {t('classrooms.stream.attendance.title')} · <b className="font-semibold">{t('classrooms.stream.attendance.here', { present: formatNumber(register.present), total: formatNumber(register.marked) })}</b>
    </span>
  )
  if (quiet) {
    return (
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2">
        <span className="flex-1">{head}</span>
        <span className="max-w-60">{dots}</span>
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-2 border-s-2 border-separator py-1 ps-4">
      {head}
      {register.by && <span className="text-xs text-text-secondary">{t('classrooms.stream.attendance.by', { name: register.by })}</span>}
      {dots}
      {register.away.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-1 p-0">
          {register.away.map((a) => (
            <li key={a.studentId} className="text-sm text-text-primary">
              <span className="font-medium">{a.name}</span>
              <span className="text-text-secondary"> · {a.reason ?? t('classrooms.stream.attendance.noReason')}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function RoutineCard({ routine }: { routine: StreamRoutine }) {
  const { t, formatNumber } = useAcademicsI18n()
  const words = useDayWords()
  const { papers, exam } = routine
  return (
    <article className={cn(CARD, 'flex flex-col gap-3 p-4')}>
      <div>
        <h3 className="m-0 text-base font-semibold text-text-primary">{t('classrooms.stream.routine.title', { exam: exam.examName })}</h3>
        <p className="m-0 text-sm text-text-secondary">
          {t('classrooms.stream.routine.sub', { count: papers.length, n: formatNumber(papers.length), day: words.dayMonth(papers[0].date) })}
        </p>
      </div>
      <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
        {papers.map((paper) => (
          <li key={`${paper.date}-${paper.subject}`} className="flex w-24 flex-col rounded-xl bg-background-tertiary px-2.5 py-2">
            <span className="text-xs text-text-secondary">{words.weekday(paper.date, 'short')}</span>
            <span className="text-lg font-semibold leading-6 tabular-nums text-text-primary">{words.date(paper.date)}</span>
            <span className="truncate text-xs font-medium text-text-primary">{paper.subject}</span>
          </li>
        ))}
      </ul>
    </article>
  )
}
