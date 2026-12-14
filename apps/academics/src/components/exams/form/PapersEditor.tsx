/**
 * Papers and marks (ExamForm step 5): copy from an earlier exam, add a course
 * taught in the exam's grades, split a paper into Theory and Practical, set
 * full and pass marks per part, and the day and times it is sat (#1743). A
 * course taught in only some of the exam's grades is sat by those grades only
 * (B23); a paper with marks cannot be removed or have its parts changed (B8).
 */
import { useState } from 'react'
import { Copy, Plus, X } from 'lucide-react'
import type { CourseResponseDto } from '@aibrains/shared-types'
import { BandAction, EmptyState, Switch, cn, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@edforge/ui'
import { Input } from '@edforge/ui/forms'
import { eligibleCourses, gradeFit, paperDraftFromCourse, paperErrors, passFor, sittingGrades, splitDefaults, type PaperDraft } from '../../../lib/exams/papers'
import { examDays } from '../../../lib/exams/dates'
import { gradeListLabel } from '../../../lib/exams/grades'
import { useAcademicsI18n } from '../../../lib/i18n'

export interface PapersEditorProps {
  papers: PaperDraft[]
  onChange: (next: PaperDraft[]) => void
  courses: readonly CourseResponseDto[]
  grades: readonly string[]
  gradeOrder: readonly string[]
  gradeLabel: (code: string) => string
  passPct: number
  /** Saved papers that already have marks (examCourseId). */
  withMarks: ReadonlySet<string>
  copySource?: { name: string; onCopy: () => void; busy?: boolean }
  locked?: boolean
  /** The exam's first and last day, for the paper's sitting day. */
  exam?: { startDate: string; endDate: string }
  dayLabel?: (iso: string) => string
}

const TH = 'px-2 py-2 text-left text-xs font-bold uppercase tracking-wide text-[rgb(var(--text-tertiary))]'
const NUM = 'w-16 text-right tabular-nums'

const toNum = (v: string) => (v.trim() === '' ? Number.NaN : Number(v))
const show = (n: number) => (Number.isFinite(n) ? String(n) : '')

export function PapersEditor({ papers, onChange, courses, grades, gradeOrder, gradeLabel, passPct, withMarks, copySource, locked, exam, dayLabel = (d) => d }: PapersEditorProps) {
  const { t, formatNumber } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`examModule.form.papers.${key}`, o)
  const [picker, setPicker] = useState(false)
  const eligible = eligibleCourses(courses, grades, papers)
  const addable = eligible
  const days = exam ? examDays(exam.startDate, exam.endDate) : []
  const gl = (codes: readonly string[]) => gradeListLabel(codes, gradeOrder, gradeLabel)

  const update = (key: string, patch: Partial<PaperDraft>) => onChange(papers.map((p) => (p.key === key ? { ...p, ...patch } : p)))
  const total = papers.reduce((n, p) => n + (p.split ? p.thFull + p.prFull : p.full), 0)

  return (
    <div className="flex flex-col gap-3">
      {!locked && (
        <div className="flex flex-wrap items-center gap-2">
          {copySource && (
            <BandAction tone="gold" icon={<Copy className="h-4 w-4" />} onClick={copySource.onCopy} busy={copySource.busy}>
              {k('copy', { name: copySource.name })}
            </BandAction>
          )}
          <button
            type="button"
            aria-expanded={picker}
            aria-controls="exam-course-picker"
            onClick={() => setPicker((o) => !o)}
            className="inline-flex h-10 items-center gap-2 rounded-full border border-[rgb(var(--border-primary)/0.45)] bg-[rgb(var(--background-secondary))] px-4 text-sm text-[rgb(var(--text-secondary))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {k('add')} <b className="font-semibold text-[rgb(var(--text-primary))]">{k('available', { count: addable.length })}</b>
          </button>
          <span className="ml-auto text-xs text-[rgb(var(--text-tertiary))]">{k('line', { count: papers.length, marks: formatNumber(total) })}</span>
        </div>
      )}

      {picker && !locked && (
        <div id="exam-course-picker" className="flex flex-col gap-1 rounded-xl border border-[rgb(var(--border-secondary))] bg-[rgb(var(--background-primary))] p-2.5">
          <span className="px-2 text-xs font-bold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">{k('taughtIn', { count: grades.length, grades: gl(grades) })}</span>
          {addable.length === 0 && <span className="px-2 py-1 text-sm text-[rgb(var(--text-secondary))]">{grades.length === 0 ? k('pickGradesFirst') : k('noneLeft')}</span>}
          {addable.map(({ course, fit }) => (
            <button
              key={course.courseId}
              type="button"
              onClick={() => onChange([...papers, paperDraftFromCourse(course, passPct)])}
              className="flex items-center gap-2.5 rounded-lg px-2 py-2 text-left text-sm hover:bg-[rgb(var(--background-secondary))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]"
            >
              <b className="font-semibold text-[rgb(var(--text-primary))]">{course.courseName}</b>
              <span className="font-mono text-xs text-[rgb(var(--text-tertiary))]">{course.courseCode}</span>
              <span className="ml-auto text-xs text-[rgb(var(--text-secondary))]">
                {fit === 'partial'
                  ? k('satByMeta', { grades: gl(sittingGrades(course.gradeLevels ?? [], grades)), credits: course.credits ?? '—' })
                  : k('courseMeta', { grades: gl(course.gradeLevels ?? []), credits: course.credits ?? '—' })}
              </span>
            </button>
          ))}
        </div>
      )}

      {papers.length === 0 ? (
        <EmptyState size="inline" title={k('emptyTitle')} description={k('emptyBody')} />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))]">
          <Table className="w-full text-sm">
            <TableHeader className="bg-[rgb(var(--background-primary))]">
              <TableRow>
                <TableHead scope="col" className={TH}>{k('course')}</TableHead>
                <TableHead scope="col" className={TH}>{k('split')}</TableHead>
                <TableHead scope="col" className={cn(TH, 'text-right')}>{k('theory')}</TableHead>
                <TableHead scope="col" className={cn(TH, 'text-right')}>{k('practical')}</TableHead>
                <TableHead scope="col" className={cn(TH, 'text-right')}>{k('full')}</TableHead>
                <TableHead scope="col" className={cn(TH, 'text-right')}>{k('credits')}</TableHead>
                {exam && <TableHead scope="col" className={TH}>{k('sitting')}</TableHead>}
                <TableHead scope="col" className={TH}><span className="sr-only">{k('remove')}</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {papers.map((p) => {
                const marks = !!p.examCourseId && withMarks.has(p.examCourseId)
                const errors = paperErrors(p, exam)
                const markErrors = errors.filter((e) => e !== 'sittingTimes' && e !== 'sittingOutside')
                const sitErrors = errors.filter((e) => e === 'sittingTimes' || e === 'sittingOutside')
                const fit = gradeFit(p.courseGrades, grades)
                const outside = p.courseGrades.length > 0 && fit === 'none'
                const dis = locked
                return (
                  <TableRow key={p.key} className="border-t border-[rgb(var(--border-secondary))] align-top">
                    <TableCell className="px-2 py-2.5">
                      <span className="block font-semibold text-[rgb(var(--text-primary))]">{p.courseName}</span>
                      <span className="block text-xs text-[rgb(var(--text-secondary))]">
                        {[p.courseCode, gl(p.courseGrades)].filter(Boolean).join(' · ')}
                      </span>
                      {fit === 'partial' && <span className="block text-xs text-[rgb(var(--text-secondary))]">{k('satBy', { grades: gl(sittingGrades(p.courseGrades, grades)) })}</span>}
                      {outside && <span className="block text-xs font-semibold text-[rgb(var(--state-danger-fg))]">{k('outside')}</span>}
                      {marks && <span className="block text-xs text-[rgb(var(--text-tertiary))]">{k('hasMarks')}</span>}
                    </TableCell>
                    <TableCell className="px-2 py-2.5">
                      <Switch
                        size="sm"
                        checked={p.split}
                        disabled={dis || marks}
                        aria-label={k('splitAria', { name: p.courseName })}
                        onChange={(on) => update(p.key, on ? { split: true, ...splitDefaults(p.full, passPct) } : { split: false, full: p.thFull + p.prFull, pass: p.thPass + p.prPass })}
                      />
                    </TableCell>
                    <TableCell className="px-2 py-2.5 text-right">
                      <span className="inline-flex items-center gap-1">
                        <Input
                          size="sm"
                          inputMode="numeric"
                          className={NUM}
                          disabled={dis || (p.split && marks)}
                          value={show(p.split ? p.thFull : p.full)}
                          aria-label={k(p.split ? 'thFullAria' : 'fullAria', { name: p.courseName })}
                          invalid={markErrors.length > 0}
                          onChange={(e) => {
                            const n = toNum(e.target.value)
                            update(p.key, p.split ? { thFull: n } : { full: n, pass: Number.isFinite(n) && p.pass > n ? passFor(n, passPct) : p.pass })
                          }}
                        />
                        <span aria-hidden="true">/</span>
                        <Input
                          size="sm"
                          inputMode="numeric"
                          className={NUM}
                          disabled={dis || (p.split && marks)}
                          value={show(p.split ? p.thPass : p.pass)}
                          aria-label={k(p.split ? 'thPassAria' : 'passAria', { name: p.courseName })}
                          invalid={markErrors.length > 0}
                          onChange={(e) => update(p.key, p.split ? { thPass: toNum(e.target.value) } : { pass: toNum(e.target.value) })}
                        />
                      </span>
                    </TableCell>
                    <TableCell className="px-2 py-2.5 text-right">
                      {p.split ? (
                        <span className="inline-flex items-center gap-1">
                          <Input size="sm" inputMode="numeric" className={NUM} disabled={dis || marks} value={show(p.prFull)} aria-label={k('prFullAria', { name: p.courseName })} invalid={markErrors.length > 0} onChange={(e) => update(p.key, { prFull: toNum(e.target.value) })} />
                          <span aria-hidden="true">/</span>
                          <Input size="sm" inputMode="numeric" className={NUM} disabled={dis || marks} value={show(p.prPass)} aria-label={k('prPassAria', { name: p.courseName })} invalid={markErrors.length > 0} onChange={(e) => update(p.key, { prPass: toNum(e.target.value) })} />
                        </span>
                      ) : (
                        <span className="text-xs text-[rgb(var(--text-tertiary))]">—</span>
                      )}
                    </TableCell>
                    <TableCell className="px-2 py-2.5 text-right">
                      <b className="tabular-nums text-[rgb(var(--text-primary))]">{show(p.split ? p.thFull + p.prFull : p.full) || '—'}</b>
                      {markErrors.length > 0 && <span className="block text-xs font-semibold text-[rgb(var(--state-danger-fg))]">{k(`error.${markErrors[0]}`)}</span>}
                    </TableCell>
                    <TableCell className="px-2 py-2.5 text-right">
                      <span className="tabular-nums">{p.creditHours ?? '—'}</span>
                      {p.creditHours !== undefined && p.creditHours === p.courseCredits && <span className="block text-xs text-[rgb(var(--text-tertiary))]">{k('fromCourse')}</span>}
                    </TableCell>
                    {exam && (
                      <TableCell className="min-w-56 px-2 py-2.5">
                        <span className="flex flex-col gap-1">
                          <select
                            className="h-8 w-full rounded-lg border border-[rgb(var(--border-primary)/0.45)] bg-[rgb(var(--background-primary))] px-2 text-sm disabled:opacity-60"
                            disabled={dis}
                            value={p.sittingDate ?? ''}
                            aria-label={k('dayAria', { name: p.courseName })}
                            onChange={(e) => update(p.key, e.target.value ? { sittingDate: e.target.value } : { sittingDate: undefined, startTime: undefined, endTime: undefined })}
                          >
                            <option value="">{k('notSet')}</option>
                            {p.sittingDate && !days.includes(p.sittingDate) && <option value={p.sittingDate}>{dayLabel(p.sittingDate)}</option>}
                            {days.map((d) => <option key={d} value={d}>{dayLabel(d)}</option>)}
                          </select>
                          <span className="inline-flex items-center gap-1">
                            <Input size="sm" type="time" className="w-28" disabled={dis || !p.sittingDate} value={p.startTime ?? ''} aria-label={k('startAria', { name: p.courseName })} invalid={sitErrors.length > 0} onChange={(e) => update(p.key, { startTime: e.target.value || undefined })} />
                            <span aria-hidden="true">–</span>
                            <Input size="sm" type="time" className="w-28" disabled={dis || !p.sittingDate} value={p.endTime ?? ''} aria-label={k('endAria', { name: p.courseName })} invalid={sitErrors.length > 0} onChange={(e) => update(p.key, { endTime: e.target.value || undefined })} />
                          </span>
                          {sitErrors.length > 0 && <span className="text-xs font-semibold text-[rgb(var(--state-danger-fg))]">{k(`error.${sitErrors[0]}`)}</span>}
                        </span>
                      </TableCell>
                    )}
                    <TableCell className="px-2 py-2.5">
                      {!dis && (
                        <button
                          type="button"
                          aria-label={k('removeAria', { name: p.courseName })}
                          aria-describedby={marks ? `${p.key}-marks` : undefined}
                          disabled={marks}
                          onClick={() => onChange(papers.filter((x) => x.key !== p.key))}
                          className="grid h-8 w-8 place-items-center rounded-lg text-[rgb(var(--text-secondary))] hover:bg-[rgb(var(--background-tertiary))] disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <X className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                      {marks && <span id={`${p.key}-marks`} className="sr-only">{k('hasMarks')}</span>}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  )
}
