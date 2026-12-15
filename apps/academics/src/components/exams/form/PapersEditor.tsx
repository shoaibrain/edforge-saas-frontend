/**
 * Papers, marks and timetable (ExamForm step 4): pre-filled grid of eligible
 * courses grouped by grade band, search, duplicate-name disambiguation,
 * per-band marks presets & bulk apply, auto-suggested sittings, non-blocking
 * weekend/holiday/overlap/shift-hour advice, and a read-only timetable preview.
 */
import { useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { AlertTriangle, CalendarClock, Copy, Search } from 'lucide-react'
import type { CourseResponseDto } from '@aibrains/shared-types'
import { BandAction, EmptyState, InlineAlert, Switch, cn, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@edforge/ui'
import { Input } from '@edforge/ui/forms'
import {
  MARK_PRESETS,
  applyMarksToPaper,
  autoSuggestSittings,
  buildTimetableGrid,
  eligibleCourses,
  findPaperOverlaps,
  gradeFit,
  paperBand,
  paperDraftFromCourse,
  paperErrors,
  paperSittingWarnings,
  passFor,
  sittingGrades,
  splitDefaults,
  type MarkPresetId,
  type PaperDraft,
} from '../../../lib/exams/papers'
import { examDays } from '../../../lib/exams/dates'
import { gradeListLabel, type GradeGroup } from '../../../lib/exams/grades'
import type { ExamCourseWarning } from '../../../services/academics.service'
import type { SchoolCalendarDay } from '../../../hooks/useDayStatus'
import type { SchoolShiftInfo } from '../../../hooks/useExamsContext'
import { useAcademicsI18n } from '../../../lib/i18n'

export interface PapersEditorProps {
  papers: PaperDraft[]
  onChange: (next: PaperDraft[]) => void
  courses: readonly CourseResponseDto[]
  grades: readonly string[]
  gradeOrder: readonly string[]
  gradeLabel: (code: string) => string
  archetype: string | null
  passPct: number
  policyName?: string
  /** Saved papers that already have marks (examCourseId). */
  withMarks: ReadonlySet<string>
  copySource?: { name: string; onCopy: () => void; busy?: boolean }
  locked?: boolean
  /** The exam's first and last day, for the paper's sitting day. */
  exam?: { startDate: string; endDate: string }
  dayLabel?: (iso: string) => string
  calendarDays?: ReadonlyMap<string, SchoolCalendarDay>
  shifts?: readonly SchoolShiftInfo[]
  serverWarnings?: ReadonlyMap<string, readonly ExamCourseWarning[]>
}

const TH = 'px-2 py-2 text-left text-xs font-bold uppercase tracking-wide text-[rgb(var(--text-tertiary))]'
const NUM = 'w-16 text-right tabular-nums'

const BAND_ACCENT: Record<GradeGroup, string> = {
  pre: 'border-l-4 border-l-[rgb(var(--tint-gold-border))] bg-[rgb(var(--tint-gold-bg)/0.25)]',
  g1_5: 'border-l-4 border-l-[rgb(var(--tint-teal-border))] bg-[rgb(var(--tint-teal-bg)/0.25)]',
  g6_8: 'border-l-4 border-l-[rgb(var(--state-info-border))] bg-[rgb(var(--state-info-bg)/0.25)]',
  g9plus: 'border-l-4 border-l-[rgb(var(--state-success-border))] bg-[rgb(var(--state-success-bg)/0.25)]',
  other: 'border-l-4 border-l-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))]',
}

const toNum = (v: string) => (v.trim() === '' ? Number.NaN : Number(v))
const show = (n: number) => (Number.isFinite(n) ? String(n) : '')

export function PapersEditor({
  papers,
  onChange,
  courses,
  grades,
  gradeOrder,
  gradeLabel,
  archetype,
  passPct,
  policyName,
  withMarks,
  copySource,
  locked,
  exam,
  dayLabel = (d) => d,
  calendarDays,
  shifts,
  serverWarnings,
}: PapersEditorProps) {
  const { t, formatNumber } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`examModule.form.papers.${key}`, o)
  const [search, setSearch] = useState('')
  const [bulkInputs, setBulkInputs] = useState<Partial<Record<GradeGroup, { full: string; pass: string }>>>({})

  const gl = (codes: readonly string[]) => gradeListLabel(codes, gradeOrder, gradeLabel)
  const archetypeKey = archetype === 'PABSON' ? 'PABSON' : 'GENERIC'
  const days = useMemo(() => (exam ? examDays(exam.startDate, exam.endDate) : []), [exam])

  // Eligible courses for selected grades (including ones currently ticked in `papers`)
  const allEligibleCourses = useMemo(
    () =>
      courses
        .filter((c) => c.isActive !== false && !(c as { archived?: boolean }).archived && gradeFit(c.gradeLevels, grades) !== 'none')
        .sort((a, b) => (a.courseName ?? '').localeCompare(b.courseName ?? '')),
    [courses, grades],
  )

  // Detect duplicate course names so we can label them prominently with their grade range
  const duplicateNames = useMemo(() => {
    const counts = new Map<string, number>()
    for (const c of allEligibleCourses) {
      const name = (c.courseName ?? '').trim().toLowerCase()
      counts.set(name, (counts.get(name) ?? 0) + 1)
    }
    return new Set([...counts.entries()].filter(([, n]) => n > 1).map(([name]) => name))
  }, [allEligibleCourses])

  const paperByCourseId = useMemo(() => new Map(papers.map((p) => [p.courseId, p])), [papers])
  const outsidePapers = useMemo(
    () => papers.filter((p) => !allEligibleCourses.some((c) => c.courseId === p.courseId)),
    [papers, allEligibleCourses],
  )

  const q = search.trim().toLowerCase()
  const matchesSearch = (name: string, code?: string) =>
    !q || name.toLowerCase().includes(q) || (code ?? '').toLowerCase().includes(q)

  // Group eligible courses by grade band
  const bandGroups = useMemo(() => {
    const BAND_ORDER: readonly GradeGroup[] = ['pre', 'g1_5', 'g6_8', 'g9plus', 'other']
    const map = new Map<GradeGroup, CourseResponseDto[]>()
    for (const c of allEligibleCourses) {
      if (!matchesSearch(c.courseName ?? '', c.courseCode)) continue
      const b = paperBand(c.gradeLevels ?? [], grades)
      map.set(b, [...(map.get(b) ?? []), c])
    }
    return BAND_ORDER.filter((b) => map.has(b)).map((band) => ({ band, courses: map.get(band) ?? [] }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allEligibleCourses, grades, q])

  const update = (key: string, patch: Partial<PaperDraft>) =>
    onChange(papers.map((p) => (p.key === key ? { ...p, ...patch } : p)))

  const toggleCourse = (course: CourseResponseDto, checked: boolean) => {
    const existing = paperByCourseId.get(course.courseId)
    if (checked && !existing) {
      onChange([...papers, paperDraftFromCourse(course, passPct)])
    } else if (!checked && existing) {
      if (existing.examCourseId && withMarks.has(existing.examCourseId)) return
      onChange(papers.filter((p) => p.courseId !== course.courseId))
    }
  }

  const applyPresetToBand = (bandCourses: readonly CourseResponseDto[], presetId: MarkPresetId) => {
    const ids = new Set(bandCourses.map((c) => c.courseId))
    const preset = MARK_PRESETS[presetId]
    onChange(
      papers.map((p) => {
        if (!ids.has(p.courseId)) return p
        const hasMarks = !!p.examCourseId && withMarks.has(p.examCourseId)
        return applyMarksToPaper(p, preset, hasMarks)
      }),
    )
  }

  const applyCustomToBand = (band: GradeGroup, bandCourses: readonly CourseResponseDto[]) => {
    const raw = bulkInputs[band]
    const full = toNum(raw?.full ?? '')
    const pass = toNum(raw?.pass ?? '')
    if (!Number.isInteger(full) || full < 1 || full > 1000) return
    const resolvedPass = Number.isInteger(pass) && pass >= 0 && pass <= full ? pass : passFor(full, passPct)
    const ids = new Set(bandCourses.map((c) => c.courseId))
    onChange(
      papers.map((p) => {
        if (!ids.has(p.courseId)) return p
        const hasMarks = !!p.examCourseId && withMarks.has(p.examCourseId)
        return applyMarksToPaper(p, { split: false, full, pass: resolvedPass }, hasMarks)
      }),
    )
  }

  const overlaps = useMemo(() => findPaperOverlaps(papers, grades), [papers, grades])
  const timetable = useMemo(
    () => (exam && papers.some((p) => !!p.sittingDate) ? buildTimetableGrid(papers, { ...exam, grades }, overlaps) : null),
    [papers, exam, grades, overlaps],
  )

  const total = papers.reduce((n, p) => n + (p.split ? p.thFull + p.prFull : p.full), 0)
  const addable = eligibleCourses(courses, grades, papers)

  const renderPaperCells = (p: PaperDraft, isDup: boolean) => {
    const marks = !!p.examCourseId && withMarks.has(p.examCourseId)
    const errors = paperErrors(p, exam)
    const markErrors = errors.filter((e) => e !== 'sittingTimes' && e !== 'sittingOutside')
    const sitErrors = errors.filter((e) => e === 'sittingTimes' || e === 'sittingOutside')
    const fit = gradeFit(p.courseGrades, grades)
    const outside = p.courseGrades.length > 0 && fit === 'none'
    const dis = locked
    const advice = paperSittingWarnings(p, { examGrades: grades, overlaps, calendarDays, shifts })
    const srvWarn = serverWarnings?.get(p.courseId) ?? []
    const seenCodes = new Set(advice.map((a) => a.code))
    const mergedAdvice = [
      ...advice.map((a) => ({
        code: a.code,
        text: k(`warning.${a.code}`, { detail: a.detail ?? '' }),
      })),
      ...srvWarn.filter((w) => !seenCodes.has(w.code as typeof advice[number]['code'])).map((w) => ({
        code: w.code,
        text: w.message,
      })),
    ]

    return (
      <>
        <TableCell className="px-2 py-2.5">
          <span className="flex flex-wrap items-center gap-1.5">
            <b className="font-semibold text-[rgb(var(--text-primary))]">{p.courseName}</b>
            {isDup && p.courseGrades.length > 0 && (
              <span className="rounded-md bg-[rgb(var(--tint-teal-bg))] px-1.5 py-0.5 text-xs font-semibold text-[rgb(var(--tint-ink))]">
                {gl(p.courseGrades)}
              </span>
            )}
          </span>
          <span className="block text-xs text-[rgb(var(--text-secondary))]">
            {[p.courseCode, gl(p.courseGrades)].filter(Boolean).join(' · ')}
          </span>
          {fit === 'partial' && (
            <span className="block text-xs text-[rgb(var(--text-secondary))]">
              {k('satBy', { grades: gl(sittingGrades(p.courseGrades, grades)) })}
            </span>
          )}
          {outside && <span className="block text-xs font-semibold text-[rgb(var(--state-danger-fg))]">{k('outside')}</span>}
          {marks && <span className="block text-xs text-[rgb(var(--text-tertiary))]">{k('hasMarks')}</span>}
          {mergedAdvice.map((w, idx) => (
            <span key={`${w.code}-${idx}`} className="mt-1 inline-flex items-center gap-1 rounded-md bg-[rgb(var(--state-warning-bg))] px-1.5 py-0.5 text-xs font-medium text-[rgb(var(--state-warning-fg))]">
              <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
              {w.text}
            </span>
          ))}
        </TableCell>
        <TableCell className="px-2 py-2.5">
          <Switch
            size="sm"
            checked={p.split}
            disabled={dis || marks}
            aria-label={k('splitAria', { name: p.courseName })}
            onChange={(on) =>
              update(
                p.key,
                on
                  ? { split: true, ...splitDefaults(p.full, passPct) }
                  : { split: false, full: p.thFull + p.prFull, pass: p.thPass + p.prPass },
              )
            }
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
                update(
                  p.key,
                  p.split
                    ? { thFull: n }
                    : { full: n, pass: Number.isFinite(n) && p.pass > n ? passFor(n, passPct) : p.pass },
                )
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
              <Input
                size="sm"
                inputMode="numeric"
                className={NUM}
                disabled={dis || marks}
                value={show(p.prFull)}
                aria-label={k('prFullAria', { name: p.courseName })}
                invalid={markErrors.length > 0}
                onChange={(e) => update(p.key, { prFull: toNum(e.target.value) })}
              />
              <span aria-hidden="true">/</span>
              <Input
                size="sm"
                inputMode="numeric"
                className={NUM}
                disabled={dis || marks}
                value={show(p.prPass)}
                aria-label={k('prPassAria', { name: p.courseName })}
                invalid={markErrors.length > 0}
                onChange={(e) => update(p.key, { prPass: toNum(e.target.value) })}
              />
            </span>
          ) : (
            <span className="text-xs text-[rgb(var(--text-tertiary))]">—</span>
          )}
        </TableCell>
        <TableCell className="px-2 py-2.5 text-right">
          <b className="tabular-nums text-[rgb(var(--text-primary))]">{show(p.split ? p.thFull + p.prFull : p.full) || '—'}</b>
          {markErrors.length > 0 && (
            <span className="block text-xs font-semibold text-[rgb(var(--state-danger-fg))]">{k(`error.${markErrors[0]}`)}</span>
          )}
        </TableCell>
        <TableCell className="px-2 py-2.5 text-right">
          <span className="tabular-nums">{p.creditHours ?? '—'}</span>
          {p.creditHours !== undefined && p.creditHours === p.courseCredits && (
            <span className="block text-xs text-[rgb(var(--text-tertiary))]">{k('fromCourse')}</span>
          )}
        </TableCell>
        {exam && (
          <TableCell className="min-w-56 px-2 py-2.5">
            <span className="flex flex-col gap-1">
              <select
                className="h-8 w-full rounded-lg border border-[rgb(var(--border-primary)/0.45)] bg-[rgb(var(--background-primary))] px-2 text-sm disabled:opacity-60"
                disabled={dis}
                value={p.sittingDate ?? ''}
                aria-label={k('dayAria', { name: p.courseName })}
                onChange={(e) =>
                  update(
                    p.key,
                    e.target.value
                      ? { sittingDate: e.target.value }
                      : { sittingDate: undefined, startTime: undefined, endTime: undefined },
                  )
                }
              >
                <option value="">{k('notSet')}</option>
                {p.sittingDate && !days.includes(p.sittingDate) && <option value={p.sittingDate}>{dayLabel(p.sittingDate)}</option>}
                {days.map((d) => {
                  const cal = calendarDays?.get(d)
                  const closed = cal && !cal.isInstructionalDay
                  const note = closed ? cal.name ?? cal.reason ?? k('nonSchoolDay') : ''
                  return (
                    <option key={d} value={d} className={closed ? 'text-[rgb(var(--text-tertiary))]' : undefined}>
                      {closed ? `${dayLabel(d)} (${note})` : dayLabel(d)}
                    </option>
                  )
                })}
              </select>
              <span className="inline-flex items-center gap-1">
                <Input
                  size="sm"
                  type="time"
                  className="w-28"
                  disabled={dis || !p.sittingDate}
                  value={p.startTime ?? ''}
                  aria-label={k('startAria', { name: p.courseName })}
                  invalid={sitErrors.length > 0}
                  onChange={(e) => update(p.key, { startTime: e.target.value || undefined })}
                />
                <span aria-hidden="true">–</span>
                <Input
                  size="sm"
                  type="time"
                  className="w-28"
                  disabled={dis || !p.sittingDate}
                  value={p.endTime ?? ''}
                  aria-label={k('endAria', { name: p.courseName })}
                  invalid={sitErrors.length > 0}
                  onChange={(e) => update(p.key, { endTime: e.target.value || undefined })}
                />
              </span>
              {sitErrors.length > 0 && (
                <span className="text-xs font-semibold text-[rgb(var(--state-danger-fg))]">{k(`error.${sitErrors[0]}`)}</span>
              )}
            </span>
          </TableCell>
        )}
      </>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[rgb(var(--border-secondary))] bg-[rgb(var(--background-primary))] px-3.5 py-2.5 text-xs text-[rgb(var(--text-secondary))]">
        <span>
          {k('passDefaultSource', {
            pct: formatNumber(passPct),
            source: policyName ?? (archetype ?? k('schoolDefault')),
          })}
        </span>
        <Link to="/classrooms" search={{ tab: 'policies' } as never} className="font-semibold text-[rgb(var(--tint-ink))] hover:underline">
          {k('policyLink')}
        </Link>
      </div>

      {!locked && grades.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-52 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[rgb(var(--text-tertiary))]" aria-hidden="true" />
            <Input
              size="sm"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={k('searchPlaceholder')}
              aria-label={k('searchAria')}
              className="pl-9"
            />
          </div>
          {copySource && (
            <BandAction tone="gold" icon={<Copy className="h-4 w-4" />} onClick={copySource.onCopy} busy={copySource.busy}>
              {k('copy', { name: copySource.name })}
            </BandAction>
          )}
          {exam && papers.length > 0 && (
            <button
              type="button"
              onClick={() => onChange(autoSuggestSittings(papers, { ...exam, grades }, { calendarDays, shifts }))}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[rgb(var(--border-primary)/0.45)] bg-[rgb(var(--background-secondary))] px-3.5 text-xs font-semibold text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))]"
            >
              <CalendarClock className="h-3.5 w-3.5 text-[rgb(var(--tint-ink))]" aria-hidden="true" />
              {k('autoSchedule')}
            </button>
          )}
          <span className="ml-auto text-xs text-[rgb(var(--text-tertiary))]">
            {k('line', { count: papers.length, marks: formatNumber(total) })}
            {addable.length > 0 ? ` · ${k('unticked', { count: addable.length })}` : ''}
          </span>
        </div>
      )}

      {overlaps.length > 0 && (
        <InlineAlert variant="warning" title={k('clashTitle')}>
          <ul className="flex flex-col gap-1 text-sm">
            {overlaps.map((o) => (
              <li key={`${o.a.key}-${o.b.key}`}>
                {k('clashLine', {
                  a: o.a.courseName,
                  b: o.b.courseName,
                  grades: gl(o.sharedGrades),
                  date: dayLabel(o.date),
                })}
              </li>
            ))}
          </ul>
        </InlineAlert>
      )}

      {grades.length === 0 ? (
        <EmptyState size="inline" title={k('pickGradesFirst')} description={k('emptyBody')} />
      ) : allEligibleCourses.length === 0 && papers.length === 0 ? (
        <EmptyState size="inline" title={k('emptyTitle')} description={k('emptyBody')} />
      ) : (
        <div className="flex flex-col gap-4">
          {bandGroups.map(({ band, courses: bandCourses }) => {
            const bandPaperCount = bandCourses.filter((c) => paperByCourseId.has(c.courseId)).length
            const bulk = bulkInputs[band] ?? { full: '', pass: '' }
            return (
              <div key={band} className="overflow-hidden rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))]">
                <div className={cn('flex flex-wrap items-center justify-between gap-2 border-b border-[rgb(var(--border-secondary))] px-3 py-2.5', BAND_ACCENT[band])}>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-[rgb(var(--text-primary))]">
                      {t(`examModule.form.gradeGroups.${archetypeKey}.${band}`)}
                    </span>
                    <span className="rounded-full bg-[rgb(var(--background-primary))] px-2 py-0.5 text-xs font-medium text-[rgb(var(--text-secondary))]">
                      {k('bandIncluded', { included: bandPaperCount, total: bandCourses.length })}
                    </span>
                  </div>
                  {!locked && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-medium text-[rgb(var(--text-tertiary))]">{k('presetsLabel')}</span>
                      {(['ecd_50', 'std_100', 'split_75_25'] as const).map((presetId) => (
                        <button
                          key={presetId}
                          type="button"
                          onClick={() => applyPresetToBand(bandCourses, presetId)}
                          className="rounded-full border border-[rgb(var(--border-primary)/0.4)] bg-[rgb(var(--background-primary))] px-2.5 py-1 text-xs font-medium text-[rgb(var(--text-primary))] hover:border-[rgb(var(--tint-border))]"
                        >
                          {k(`preset.${presetId}`)}
                        </button>
                      ))}
                      <span className="mx-1 h-4 w-px bg-[rgb(var(--border-secondary))]" aria-hidden="true" />
                      <Input
                        size="sm"
                        inputMode="numeric"
                        className="w-14 text-right tabular-nums"
                        placeholder={k('bulkFull')}
                        aria-label={k('bulkFullAria', { band: t(`examModule.form.gradeGroups.${archetypeKey}.${band}`) })}
                        value={bulk.full}
                        onChange={(e) => setBulkInputs((s) => ({ ...s, [band]: { ...bulk, full: e.target.value } }))}
                      />
                      <span aria-hidden="true" className="text-xs text-[rgb(var(--text-tertiary))]">/</span>
                      <Input
                        size="sm"
                        inputMode="numeric"
                        className="w-14 text-right tabular-nums"
                        placeholder={k('bulkPass')}
                        aria-label={k('bulkPassAria', { band: t(`examModule.form.gradeGroups.${archetypeKey}.${band}`) })}
                        value={bulk.pass}
                        onChange={(e) => setBulkInputs((s) => ({ ...s, [band]: { ...bulk, pass: e.target.value } }))}
                      />
                      <button
                        type="button"
                        onClick={() => applyCustomToBand(band, bandCourses)}
                        className="rounded-lg bg-[rgb(var(--tint-bg))] px-2.5 py-1 text-xs font-semibold text-[rgb(var(--tint-ink))] hover:opacity-90"
                      >
                        {k('applyBand')}
                      </button>
                    </div>
                  )}
                </div>

                <div className="overflow-x-auto">
                  <Table className="w-full text-sm">
                    <TableHeader className="bg-[rgb(var(--background-primary))]">
                      <TableRow>
                        <TableHead scope="col" className={cn(TH, 'w-10')}>{k('include')}</TableHead>
                        <TableHead scope="col" className={TH}>{k('course')}</TableHead>
                        <TableHead scope="col" className={TH}>{k('split')}</TableHead>
                        <TableHead scope="col" className={cn(TH, 'text-right')}>{k('theory')}</TableHead>
                        <TableHead scope="col" className={cn(TH, 'text-right')}>{k('practical')}</TableHead>
                        <TableHead scope="col" className={cn(TH, 'text-right')}>{k('full')}</TableHead>
                        <TableHead scope="col" className={cn(TH, 'text-right')}>{k('credits')}</TableHead>
                        {exam && <TableHead scope="col" className={TH}>{k('sitting')}</TableHead>}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {bandCourses.map((c) => {
                        const p = paperByCourseId.get(c.courseId)
                        const hasMarks = !!p?.examCourseId && withMarks.has(p.examCourseId)
                        const isDup = duplicateNames.has((c.courseName ?? '').trim().toLowerCase())
                        if (!p) {
                          return (
                            <TableRow key={c.courseId} className="border-t border-[rgb(var(--border-secondary))] opacity-70">
                              <TableCell className="px-2 py-2.5">
                                <input
                                  type="checkbox"
                                  checked={false}
                                  disabled={locked}
                                  aria-label={k('includeAria', { name: c.courseName })}
                                  onChange={(e) => toggleCourse(c, e.target.checked)}
                                  className="h-4 w-4 rounded border-[rgb(var(--border-primary))]"
                                />
                              </TableCell>
                              <TableCell className="px-2 py-2.5" colSpan={exam ? 7 : 6}>
                                <span className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-medium text-[rgb(var(--text-primary))]">{c.courseName}</span>
                                  {isDup && (c.gradeLevels?.length ?? 0) > 0 && (
                                    <span className="rounded-md bg-[rgb(var(--background-tertiary))] px-1.5 py-0.5 text-xs text-[rgb(var(--text-secondary))]">
                                      {gl(c.gradeLevels ?? [])}
                                    </span>
                                  )}
                                  <span className="text-xs text-[rgb(var(--text-tertiary))]">
                                    {[c.courseCode, gl(c.gradeLevels ?? [])].filter(Boolean).join(' · ')}
                                  </span>
                                </span>
                              </TableCell>
                            </TableRow>
                          )
                        }
                        return (
                          <TableRow key={p.key} className="border-t border-[rgb(var(--border-secondary))] align-top">
                            <TableCell className="px-2 py-3">
                              <input
                                type="checkbox"
                                checked
                                disabled={locked || hasMarks}
                                aria-label={k('includeAria', { name: p.courseName })}
                                onChange={(e) => toggleCourse(c, e.target.checked)}
                                className="h-4 w-4 rounded border-[rgb(var(--border-primary))]"
                              />
                            </TableCell>
                            {renderPaperCells(p, isDup)}
                          </TableRow>
                        )
                      })}
                    </TableBody>
                  </Table>
                </div>
              </div>
            )
          })}

          {outsidePapers.length > 0 && (
            <div className="overflow-x-auto rounded-2xl border border-[rgb(var(--state-danger-border)/0.5)] bg-[rgb(var(--background-secondary))]">
              <Table className="w-full text-sm">
                <TableBody>
                  {outsidePapers.map((p) => {
                    const hasMarks = !!p.examCourseId && withMarks.has(p.examCourseId)
                    return (
                      <TableRow key={p.key} className="border-t border-[rgb(var(--border-secondary))] align-top">
                        <TableCell className="px-2 py-3">
                          <input
                            type="checkbox"
                            checked
                            disabled={locked || hasMarks}
                            aria-label={k('includeAria', { name: p.courseName })}
                            onChange={() => onChange(papers.filter((x) => x.key !== p.key))}
                            className="h-4 w-4 rounded border-[rgb(var(--border-primary))]"
                          />
                        </TableCell>
                        {renderPaperCells(p, false)}
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      )}

      {timetable && timetable.rows.length > 0 && (
        <div className="flex flex-col gap-2 rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-primary))] p-4">
          <h3 className="text-sm font-semibold text-[rgb(var(--text-primary))]">{k('timetableTitle')}</h3>
          <div className="overflow-x-auto">
            <Table className="w-full text-xs">
              <TableHeader>
                <TableRow>
                  <TableHead scope="col" className={TH}>{k('timetableDay')}</TableHead>
                  {timetable.bands.map((b) => (
                    <TableHead key={b} scope="col" className={TH}>
                      {t(`examModule.form.gradeGroups.${archetypeKey}.${b}`)}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {timetable.rows.map((row) => {
                  const cal = calendarDays?.get(row.date)
                  const closed = cal && !cal.isInstructionalDay
                  return (
                    <TableRow key={row.date} className={cn('border-t border-[rgb(var(--border-secondary))]', closed && 'bg-[rgb(var(--state-warning-bg)/0.2)]')}>
                      <TableCell className="whitespace-nowrap px-2 py-2 font-medium text-[rgb(var(--text-primary))]">
                        {dayLabel(row.date)}
                        {closed && <span className="ml-1.5 text-[rgb(var(--state-warning-fg))]">({cal.name ?? cal.reason ?? k('nonSchoolDay')})</span>}
                      </TableCell>
                      {timetable.bands.map((b) => {
                        const cell = row.cells[b]
                        return (
                          <TableCell key={b} className={cn('px-2 py-2', cell?.hasClash && 'bg-[rgb(var(--state-warning-bg)/0.35)]')}>
                            {!cell || cell.papers.length === 0 ? (
                              <span className="text-[rgb(var(--text-tertiary))]">—</span>
                            ) : (
                              <ul className="flex flex-col gap-0.5">
                                {cell.papers.map((p) => (
                                  <li key={p.key} className="font-medium text-[rgb(var(--text-primary))]">
                                    {p.courseName}
                                    {p.startTime && p.endTime ? (
                                      <span className="ml-1 font-normal text-[rgb(var(--text-secondary))]">
                                        {p.startTime}–{p.endTime}
                                      </span>
                                    ) : null}
                                  </li>
                                ))}
                              </ul>
                            )}
                          </TableCell>
                        )
                      })}
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        </div>
      )}
    </div>
  )
}
