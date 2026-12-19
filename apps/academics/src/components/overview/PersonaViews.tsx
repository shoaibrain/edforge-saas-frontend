/**
 * The overview for a counselor (Check in, Students to check on) and for a
 * teacher (Up next, Your day, Marks to finish), per the approved screen's
 * persona states. Each figure comes from the reads the page already shares.
 */
import { ChevronRight } from 'lucide-react'
import { Button, cn } from '@edforge/ui'
import { localDigits } from '@edforge/date-utils'
import { useAcademicsI18n } from '../../lib/i18n'
import type { ClassRow } from '../school/classes/classes-model'
import { gradeWord } from '../school/classes/classes-model'

const p = (key: string) => `moduleOverview.today.persona.${key}`

const CARD = 'rounded-2xl bg-[rgb(var(--background-secondary))] p-6 shadow-raised'
const LIST = 'm-0 list-none overflow-hidden rounded-2xl bg-[rgb(var(--background-secondary))] p-0 shadow-raised'
const ROW = 'flex w-full items-center gap-3 border-t-[0.5px] border-[rgb(var(--separator))] px-4 py-3 text-start first:border-t-0'

export function SectionHeading({ children }: { children: string }) {
  return (
    <h2 className="m-0 mb-2 px-1 font-[family-name:var(--font-display)] text-lg font-semibold leading-6.5 text-[rgb(var(--text-primary))] [font-variation-settings:'wdth'_88]">
      {children}
    </h2>
  )
}

export interface CheckInStudent {
  id: string
  name: string
  grade?: string
  rate: number | null
  absentDays: number
}

export function CounselorView({
  students,
  total,
  onSeeAll,
  onOpen,
}: {
  students: readonly CheckInStudent[]
  total: number
  onSeeAll: () => void
  onOpen: (id: string) => void
}) {
  const { t, formatNumber, i18n } = useAcademicsI18n()
  const lang = i18n.language
  const n = (v: number) => localDigits(formatNumber(v), lang)
  const digits = (s: string) => localDigits(s, lang)
  if (total === 0) return null
  return (
    <>
      <section className={CARD} data-check-in="">
        <p className="m-0 text-sm font-semibold text-[rgb(var(--text-secondary))]">{t(p('checkIn.label'))}</p>
        <h2 className="m-0 mt-2 font-[family-name:var(--font-display)] text-2xl font-semibold leading-8 text-[rgb(var(--text-primary))] [font-variation-settings:'wdth'_88]">
          {t(p('checkIn.title'), { count: total, n: n(total) })}
        </h2>
        <p className="m-0 mt-1 text-sm text-[rgb(var(--text-secondary))]">{t(p('checkIn.sub'))}</p>
        <Button className="mt-4 h-10 rounded-full" onClick={onSeeAll}>
          {t(p('checkIn.go'), { count: total, n: n(total) })}
        </Button>
      </section>
      <section aria-label={t(p('toCheck'))}>
        <SectionHeading>{t(p('toCheck'))}</SectionHeading>
        <ul className={LIST}>
          {students.map((s) => (
            <li key={s.id}>
              <button type="button" className={cn(ROW, 'hover:bg-[rgb(var(--background-tertiary))]')} onClick={() => onOpen(s.id)}>
                <span className="min-w-0 flex-1">
                  <span className="block text-[0.9375rem] font-semibold leading-5 text-[rgb(var(--text-primary))]">{s.name}</span>
                  <span className="block text-[0.8125rem] leading-4.5 text-[rgb(var(--text-secondary))]">
                    {[s.grade ? gradeWord(s.grade, t, digits) : null, t(p('absentDays'), { count: s.absentDays, n: n(s.absentDays) })]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </span>
                {s.rate !== null && <span className="text-sm tabular-nums text-[rgb(var(--text-secondary))]">{n(Math.round(s.rate))}%</span>}
                <ChevronRight aria-hidden="true" className="h-4 w-4 flex-none text-[rgb(var(--text-tertiary))] rtl:rotate-180" />
              </button>
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}

export function TeacherView({
  rows,
  onTakeAttendance,
  onOpenClass,
}: {
  rows: readonly ClassRow[]
  onTakeAttendance: (row: ClassRow) => void
  onOpenClass: (row: ClassRow) => void
}) {
  const { t, formatNumber, i18n } = useAcademicsI18n()
  const n = (v: number) => localDigits(formatNumber(v), i18n.language)
  const upNext = rows.find((r) => r.today === 'notTaken') ?? rows[0]
  if (!upNext) return null
  const notTaken = upNext.today === 'notTaken'
  return (
    <>
      <section className={CARD} data-up-next="">
        <p className="m-0 text-sm font-semibold text-[rgb(var(--text-secondary))]">{t(p('upNext.label'))}</p>
        <h2 className="m-0 mt-2 font-[family-name:var(--font-display)] text-2xl font-semibold leading-8 text-[rgb(var(--text-primary))] [font-variation-settings:'wdth'_88]">
          {upNext.room ? t(p('upNext.titleRoom'), { class: upNext.name, room: upNext.room }) : upNext.name}
        </h2>
        <p className="m-0 mt-1 text-sm text-[rgb(var(--text-secondary))]">
          {t(p(notTaken ? 'upNext.notTaken' : 'upNext.taken'), { count: upNext.students, n: n(upNext.students) })}
        </p>
        {notTaken && (
          <Button className="mt-4 h-10 rounded-full" onClick={() => onTakeAttendance(upNext)}>
            {t(p('upNext.take'))}
          </Button>
        )}
      </section>
      <section aria-label={t(p('yourDay'))}>
        <SectionHeading>{t(p('yourDay'))}</SectionHeading>
        <ul className={LIST}>
          {rows.map((r) => (
            <li key={r.id}>
              <button type="button" className={cn(ROW, 'hover:bg-[rgb(var(--background-tertiary))]')} onClick={() => onOpenClass(r)}>
                <span className="min-w-0 flex-1">
                  <span className="block text-[0.9375rem] font-semibold leading-5 text-[rgb(var(--text-primary))]">{r.name}</span>
                  <span
                    className={cn(
                      'block text-[0.8125rem] leading-4.5',
                      r.today === 'notTaken' ? 'text-[rgb(var(--state-warning-fg))]' : 'text-[rgb(var(--text-secondary))]',
                    )}
                  >
                    {[r.room, r.today === 'notTaken' ? t(p('yourDayNotTaken')) : null].filter(Boolean).join(' · ') ||
                      t(p('students'), { count: r.students, n: n(r.students) })}
                  </span>
                </span>
                <ChevronRight aria-hidden="true" className="h-4 w-4 flex-none text-[rgb(var(--text-tertiary))] rtl:rotate-180" />
              </button>
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}
