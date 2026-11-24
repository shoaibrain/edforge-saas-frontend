/**
 * Gradebook insights (?tab=gradebook&gview=insights): classwork marks so far
 * this term, from each classroom's own grades and the default policy. Each
 * student counts once; blanks and classrooms with no marks are left out;
 * pre-primary students are shown without pass or fail.
 *
 * Replaces the Grade Analytics view, which read the school overview endpoint
 * (fixed 60% pass mark and A–F buckets, students counted twice, blanks as 0).
 */
import { useMemo, useState, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { Info } from 'lucide-react'
import { cn } from '@edforge/ui'
import { useAcademicsI18n } from '../../../lib/i18n'
import { sortGradeCodes } from '../../../schemas/course.form'
import { gradesLabel, type ClassroomRow } from '../../../lib/school/classrooms'
import { buildInsights, type InsightsBook, type InsightsPolicy } from '../../../lib/school/insights'
import { letterFor } from '../../../lib/school/policy'
import { PulseBand, PulseSection } from '@edforge/ui'
import { LetterColumns, PercentBars, ScatterPlot } from '../Charts'
import { UserAvatar } from '../../common/UserAvatar'
import { useStudentRates } from './useStudentRates'

type Translate = (key: string, values?: Record<string, unknown>) => string

function Card({ title, sub, aside, children, className }: { title: string; sub?: string; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section aria-label={title} className={cn('flex flex-col gap-3 rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] p-5', className)}>
      <div className="flex flex-wrap items-start gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="text-base font-bold text-[rgb(var(--text-primary))]">{title}</h3>
          {sub && <p className="text-sm text-[rgb(var(--text-secondary))]">{sub}</p>}
        </div>
        {aside}
      </div>
      {children}
    </section>
  )
}

function seg(on: boolean): string {
  return cn('inline-flex h-7 items-center rounded-md px-2.5 text-xs', on ? 'bg-[rgb(var(--background-secondary))] font-semibold text-[rgb(var(--text-primary))] shadow-sm' : 'font-medium text-[rgb(var(--text-secondary))]')
}

export function Insights({
  schoolId,
  rows,
  books,
  policy,
  passMark,
  termName,
  termId,
  yearStart,
  today,
  courseId,
}: {
  schoolId: string
  rows: readonly ClassroomRow[]
  books: ReadonlyMap<string, InsightsBook>
  policy: InsightsPolicy | null
  passMark: number | null
  termName: string
  termId: string | null
  yearStart: string
  today: string
  courseId: string | null
}) {
  const { t } = useAcademicsI18n()
  const [band, setBand] = useState<'upper' | 'pre'>('upper')
  const data = useMemo(() => buildInsights({ rows, books, policy, passMark, courseId, gradeOrder: sortGradeCodes }), [rows, books, policy, passMark, courseId])
  const ids = useMemo(() => data.students.map((s) => s.studentId), [data.students])
  // Wait for every classroom's grades, so the student list stops growing and earlier reads are not cancelled.
  const allLoaded = rows.filter((r) => r.isActive).every((r) => books.has(r.id))
  const { rates } = useStudentRates(schoolId, ids, yearStart, today, allLoaded)
  const grade = (g: string) => gradesLabel([g], t)

  const upper = data.students.length - data.prePrimaryCount
  const letters = data.letters.map((l) => ({ letter: l.letter, range: `${l.min}–${l.max}`, count: band === 'upper' ? l.upper : l.pre, passing: l.passing }))
  const points = data.students
    .filter((s) => rates.has(s.studentId))
    .map((s) => ({
      key: s.studentId,
      x: rates.get(s.studentId) ?? 0,
      y: s.average,
      muted: s.prePrimary,
      label: t('school.insights.dot', { name: s.name, grade: grade(s.grade), attendance: Math.round(rates.get(s.studentId) ?? 0), avg: s.average }),
    }))
  const zeroRates = data.zero.map((z) => rates.get(z.studentId)).filter((r): r is number => typeof r === 'number')
  const zeroAttendance = zeroRates.length ? Math.round(zeroRates.reduce((a, b) => a + b, 0) / zeroRates.length) : null
  const zeroIn = [...new Set(data.zero.map((z) => z.classroomTitle))]

  if (data.classroomsWithMarks === 0) {
    return (
      <p className="rounded-xl bg-[rgb(var(--background-primary))] px-4 py-8 text-center text-sm text-[rgb(var(--text-secondary))]">{t('school.insights.empty', { term: termName })}</p>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-3 rounded-xl bg-[rgb(var(--crayon-blue-soft))] px-4 py-3 text-sm text-[rgb(var(--crayon-blue-ink))]">
        <Info className="mt-0.5 h-4 w-4 flex-none" aria-hidden="true" />
        <span>
          <b className="font-semibold">{t('school.insights.noteTitle')}</b> {t('school.insights.note', { blanks: data.blanks, classrooms: data.noMarksClassrooms, seats: data.noMarksSeats })}
        </span>
      </div>

      <PulseBand label={t('school.insights.bandLabel', { term: termName })}>
        <PulseSection tone="violet" label={t('school.insights.withMarks')} value={String(data.students.length)} unit={t('school.insights.ofStudents', { count: data.totalStudents })} caption={t('school.insights.inClassrooms', { count: data.classroomsWithMarks })} />
        <PulseSection
          tone="blue"
          label={t('school.insights.average')}
          value={data.average === null ? '—' : `${data.average}%`}
          unit={t('school.insights.enteredMarks')}
          caption={data.prePrimaryCount > 0 && !courseId ? t('school.insights.mixNote', { pre: data.prePrimaryCount, total: data.students.length }) : undefined}
        />
        <PulseSection
          tone="red"
          label={passMark === null ? t('school.insights.belowPassNoMark') : t('school.insights.belowPass', { mark: passMark })}
          value={String(data.belowPass.length)}
          unit={t('school.insights.upperOnly')}
          caption={data.prePrimaryCount > 0 ? t('school.insights.preNotJudged') : undefined}
        />
        <PulseSection tone="orange" label={t('school.gradebook.hero.toCheck')} value={String(data.zero.length)} unit={t('school.gradebook.hero.zero')} caption={zeroIn.length === 1 ? t('school.insights.allIn', { name: zeroIn[0] }) : undefined} />
      </PulseBand>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <Card
            title={t('school.insights.letters')}
            sub={t('school.insights.lettersSub')}
            aside={
              data.prePrimaryCount > 0 && upper > 0 ? (
                <div role="group" aria-label={t('school.insights.bandToggle')} className="inline-flex gap-0.5 rounded-lg bg-[rgb(var(--background-tertiary))] p-0.5">
                  <button type="button" aria-pressed={band === 'upper'} onClick={() => setBand('upper')} className={seg(band === 'upper')}>{t('school.insights.upperCount', { count: upper })}</button>
                  <button type="button" aria-pressed={band === 'pre'} onClick={() => setBand('pre')} className={seg(band === 'pre')}>{t('school.insights.preCount', { count: data.prePrimaryCount })}</button>
                </div>
              ) : undefined
            }
          >
            <LetterColumns
              letters={letters}
              muted={band === 'pre'}
              label={t('school.insights.lettersAria', { list: letters.map((l) => `${l.letter} ${l.count}`).join(', ') })}
              passLabel={passMark === null ? '' : t('school.insights.passLine', { mark: passMark })}
            />
            {band === 'pre' && <p className="text-xs text-[rgb(var(--text-tertiary))]">{t('school.gradebook.panel.prePrimary')}</p>}
          </Card>

          <Card title={t('school.insights.scatter')} sub={t('school.insights.scatterSub')}>
            {points.length === 0 ? (
              <p className="text-sm text-[rgb(var(--text-tertiary))]">{t('school.insights.noAttendance')}</p>
            ) : (
              <ScatterPlot
                points={points}
                xLine={90}
                yLine={passMark}
                label={t('school.insights.scatterAria', { count: points.length })}
                xLabel={t('school.insights.xAxis')}
                yLabel={t('school.insights.yAxis')}
              />
            )}
            {data.zero.length > 0 && zeroAttendance !== null && zeroAttendance >= 90 && (
              <p className="rounded-lg bg-[rgb(var(--crayon-gold-soft))] px-3 py-2 text-sm text-[rgb(var(--crayon-gold-ink))]">
                <b className="font-semibold">{t('school.insights.notAbsence')}</b> {t('school.insights.notAbsenceBody', { count: data.zero.length, pct: zeroAttendance })}
              </p>
            )}
          </Card>

          <div className="grid grid-cols-1 gap-4 2xl:grid-cols-2">
            <Card title={t('school.insights.byGrade')} sub={t('school.insights.byGradeSub')}>
              <PercentBars
                label={t('school.insights.byGrade')}
                passMark={passMark}
                passLabel={t('school.insights.passShort', { mark: passMark ?? '' })}
                items={data.byGrade.map((g) => ({
                  key: g.grade,
                  label: grade(g.grade),
                  value: g.average,
                  muted: g.prePrimary,
                  note: g.prePrimary ? t('school.insights.notJudgedCount', { count: g.count }) : t('school.insights.studentsCount', { count: g.count }),
                }))}
              />
              {data.gradesWithoutMarks.length > 0 && (
                <p className="text-xs text-[rgb(var(--text-tertiary))]">{t('school.insights.noMarksGrades', { list: data.gradesWithoutMarks.map(grade).join(', ') })}</p>
              )}
            </Card>
            <Card title={t('school.insights.byCategory')} sub={t('school.insights.byCategorySub')}>
              <PercentBars
                label={t('school.insights.byCategory')}
                passMark={passMark}
                passLabel={t('school.insights.passShort', { mark: passMark ?? '' })}
                items={data.byCategory.map((c) => ({
                  key: c.categoryId || 'none',
                  label: c.name || t('school.insights.noCategory'),
                  chip: c.weight === null ? undefined : `${c.weight}%`,
                  value: c.average,
                  note: c.assessments === 0 ? t('school.insights.noneYet') : t('school.insights.assessmentsCount', { count: c.assessments }),
                }))}
              />
            </Card>
          </div>

          <Card title={t('school.insights.byCourse')}>
            <div role="table" aria-label={t('school.insights.byCourse')} className="overflow-x-auto text-sm">
              <div role="row" className="grid min-w-max grid-cols-[minmax(200px,2fr)_90px_130px_120px_100px] gap-3 border-b border-[rgb(var(--border-secondary))] pb-2 text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">
                {['course', 'classrooms', 'withMarks', 'average', 'belowPass'].map((k) => (
                  <span key={k} role="columnheader">{t(`school.insights.col.${k}`)}</span>
                ))}
              </div>
              {data.byCourse.map((c) => (
                <div key={c.courseId} role="row" className="grid min-w-max grid-cols-[minmax(200px,2fr)_90px_130px_120px_100px] items-center gap-3 border-b border-[rgb(var(--border-secondary))] py-2 last:border-0">
                  <span role="cell" className="flex min-w-0 flex-col">
                    <span className="truncate font-semibold text-[rgb(var(--text-primary))]">{c.name || t('school.classrooms.noCourse')}</span>
                    <span className="truncate text-xs text-[rgb(var(--text-tertiary))]">{[c.code, c.prePrimary ? t('school.insights.prePrimary') : null].filter(Boolean).join(' · ')}</span>
                  </span>
                  <span role="cell" className="tabular-nums">{c.classrooms}</span>
                  <span role="cell" className="tabular-nums">{t('school.gradebook.enteredOf', { entered: c.withMarks, cells: c.students })}</span>
                  <span role="cell" className="font-semibold tabular-nums">{c.average === null ? '—' : `${c.average}%`}</span>
                  <span role="cell" className="tabular-nums">{c.belowPass === null ? <span className="text-xs text-[rgb(var(--text-tertiary))]">{t('school.gradebook.notJudgedShort')}</span> : c.belowPass}</span>
                </div>
              ))}
            </div>
          </Card>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <Card title={passMark === null ? t('school.insights.belowPassNoMark') : t('school.insights.belowPass', { mark: passMark })} sub={t('school.insights.belowSub')}>
            {data.belowPass.length === 0 ? (
              <p className="text-sm text-[rgb(var(--text-secondary))]">
                <b className="block font-semibold text-[rgb(var(--text-primary))]">{t('school.insights.noOne')}</b>
                {t('school.insights.noOneBody', { count: upper })}
              </p>
            ) : (
              <StudentList t={t} items={data.belowPass.map((s) => ({ id: s.studentId, name: s.name, line: `${grade(s.grade)} · ${s.average}%${letterFor(s.average, policy) ? ` · ${letterFor(s.average, policy)?.letter}` : ''}`, classroomId: s.classroomIds[0], termId }))} />
            )}
          </Card>
          <Card title={t('school.insights.zeroTitle')} sub={t('school.insights.zeroSub', { count: data.zero.length })}>
            {data.zero.length === 0 ? (
              <p className="text-sm text-[rgb(var(--text-tertiary))]">{t('school.insights.noZero')}</p>
            ) : (
              <StudentList t={t} items={data.zero.map((z) => ({ id: `${z.classroomId}:${z.studentId}`, name: z.name, line: t('school.insights.zeroLine', { classroom: z.classroomTitle, count: z.assessments }), classroomId: z.classroomId, termId }))} />
            )}
          </Card>
          <Card title={t('school.insights.blanksTitle')} sub={t('school.insights.blanksSub', { count: data.blanks, classrooms: data.blankClassrooms })}>
            {data.blankList.length === 0 ? (
              <p className="text-sm text-[rgb(var(--text-tertiary))]">{t('school.insights.noBlanks')}</p>
            ) : (
              <ul className="flex flex-col gap-2.5">
                {data.blankList.map((b) => (
                  <li key={b.classroomId} className="flex items-center gap-3 text-sm">
                    <span className="min-w-0 flex-1">
                      <b className="block truncate font-semibold text-[rgb(var(--text-primary))]">{b.title}</b>
                      <span className="block truncate text-xs text-[rgb(var(--text-tertiary))]">{b.items.map((i) => t('school.insights.blankItem', { name: i.name, count: i.blanks })).join(' · ')}</span>
                    </span>
                    <Link
                      to="/classrooms/$sectionId"
                      params={{ sectionId: b.classroomId }}
                      search={{ tab: 'progress', lens: 'marks', focus: 'blank', term: termId ?? undefined } as never}
                      aria-label={t('school.insights.recordFor', { name: b.title })}
                      className="text-sm font-semibold text-[rgb(var(--crayon-violet-ink))] hover:underline"
                    >
                      {t('school.classrooms.record')}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <p className="text-xs text-[rgb(var(--text-tertiary))]">{t('school.insights.scope', { term: termName })}</p>
        </div>
      </div>
    </div>
  )
}

function StudentList({ t, items }: { t: Translate; items: { id: string; name: string; line: string; classroomId: string; termId: string | null }[] }) {
  return (
    <ul className="flex flex-col gap-2.5">
      {items.map((s) => (
        <li key={s.id} className="flex items-center gap-3 text-sm">
          <UserAvatar userId={s.id.split(':').pop() ?? s.id} userName={s.name} size="sm" />
          <span className="min-w-0 flex-1">
            <b className="block truncate font-semibold text-[rgb(var(--text-primary))]">{s.name}</b>
            <span className="block truncate text-xs text-[rgb(var(--text-tertiary))]">{s.line}</span>
          </span>
          <Link
            to="/classrooms/$sectionId"
            params={{ sectionId: s.classroomId }}
            search={{ tab: 'progress', lens: 'marks', term: s.termId ?? undefined } as never}
            aria-label={t('school.insights.checkFor', { name: s.name })}
            className="text-sm font-semibold text-[rgb(var(--crayon-violet-ink))] hover:underline"
          >
            {t('school.insights.check')}
          </Link>
        </li>
      ))}
    </ul>
  )
}
