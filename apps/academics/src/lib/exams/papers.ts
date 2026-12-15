/**
 * Exam papers in the form (plan §5.2 step 5): which courses can be papers,
 * a new paper's defaults, Theory/Practical splits, grade coverage, the
 * grade-fit rule (R28) and the save diff.
 */
import type { CourseResponseDto, ExamComponentDto, ExamCourseResponseDto, ExamResponseDto } from '@aibrains/shared-types'
import { examDays } from './dates'
import { gradeGroupOf, type GradeGroup } from './grades'

/** Learning standards a paper carries (in the backend's DTO; not yet in the installed shared-types). */
export const paperStandards = (p: ExamCourseResponseDto): string[] | undefined => (p as { learningStandardIds?: string[] }).learningStandardIds

export interface PaperDraft {
  /** examCourseId for a saved paper, `new:{courseId}` otherwise. */
  key: string
  examCourseId?: string
  courseId: string
  courseName: string
  courseCode?: string
  courseGrades: string[]
  courseCredits?: number
  split: boolean
  /** Single-part full and pass marks. */
  full: number
  pass: number
  thFull: number
  thPass: number
  prFull: number
  prPass: number
  creditHours?: number
  learningStandardIds?: string[]
  /** #1743 — the day (inside the exam) and optional times the paper is sat. */
  sittingDate?: string
  startTime?: string
  endTime?: string
}

/** A paper's sitting as the backend returns it (#1743); typed here until the next shared-types publish. */
export interface PaperSitting {
  sittingDate?: string
  startTime?: string
  endTime?: string
}

export const sittingOf = (paper: object): PaperSitting => {
  const s = paper as PaperSitting
  return { ...(s.sittingDate && { sittingDate: s.sittingDate }), ...(s.startTime && { startTime: s.startTime }), ...(s.endTime && { endTime: s.endTime }) }
}

/** Grades that sit a paper: the exam's grades its course is taught in (B23 scores each student only on these). */
export function sittingGrades(courseGrades: readonly string[], examGrades: readonly string[]): string[] {
  if (courseGrades.length === 0) return [...examGrades]
  return examGrades.filter((g) => courseGrades.includes(g))
}

export type GradeFit = 'full' | 'partial' | 'none'

/** Whether a course covers every grade sitting the exam. A partial paper is sat only by the grades its course covers (B23). */
export function gradeFit(courseGrades: readonly string[] | undefined, examGrades: readonly string[]): GradeFit {
  const cg = new Set(courseGrades ?? [])
  if (examGrades.length === 0) return 'full'
  const hits = examGrades.filter((g) => cg.has(g)).length
  if (hits === 0) return 'none'
  return hits === examGrades.length ? 'full' : 'partial'
}

export interface EligibleCourse {
  course: CourseResponseDto
  fit: GradeFit
}

/** Active courses taught in at least one exam grade, minus those already a paper (one paper per course, B25). */
export function eligibleCourses(courses: readonly CourseResponseDto[], grades: readonly string[], papers: readonly Pick<PaperDraft, 'courseId'>[]): EligibleCourse[] {
  const added = new Set(papers.map((p) => p.courseId))
  return courses
    .filter((c) => c.isActive !== false && !(c as { archived?: boolean }).archived && !added.has(c.courseId))
    .map((course) => ({ course, fit: gradeFit(course.gradeLevels, grades) }))
    .filter((c) => c.fit !== 'none')
    .sort((a, b) => (a.fit === b.fit ? (a.course.courseName ?? '').localeCompare(b.course.courseName ?? '') : a.fit === 'full' ? -1 : 1))
}

export const passFor = (full: number, pct: number) => Math.min(full, Math.ceil((full * pct) / 100))

export function splitDefaults(full: number, passPct: number): Pick<PaperDraft, 'thFull' | 'thPass' | 'prFull' | 'prPass'> {
  const thFull = Math.round(full * 0.75)
  const prFull = full - thFull
  return { thFull, thPass: passFor(thFull, passPct), prFull, prPass: passFor(prFull, passPct) }
}

/** A new paper: 100 marks in one part, pass from the archetype %, credit hours from the course (B12). */
export function paperDraftFromCourse(course: CourseResponseDto, passPct: number): PaperDraft {
  return {
    key: `new:${course.courseId}`,
    courseId: course.courseId,
    courseName: course.courseName,
    courseCode: course.courseCode,
    courseGrades: course.gradeLevels ?? [],
    courseCredits: course.credits,
    split: false,
    full: 100,
    pass: passFor(100, passPct),
    ...splitDefaults(100, passPct),
    creditHours: course.credits,
  }
}

export function paperDraftFromSaved(paper: ExamCourseResponseDto, course: CourseResponseDto | undefined, passPct: number): PaperDraft {
  const th = paper.components?.find((c) => c.code === 'TH') ?? paper.components?.[0]
  const pr = paper.components?.find((c) => c.code === 'PR') ?? paper.components?.[1]
  const split = !!paper.components && paper.components.length >= 2 && !!th && !!pr
  return {
    key: paper.examCourseId,
    examCourseId: paper.examCourseId,
    courseId: paper.courseId,
    courseName: paper.courseName ?? course?.courseName ?? paper.courseCode ?? '',
    courseCode: paper.courseCode ?? course?.courseCode,
    courseGrades: course?.gradeLevels ?? [],
    courseCredits: course?.credits,
    split,
    full: paper.maxMarks,
    pass: paper.passingMarks,
    ...(split && th && pr ? { thFull: th.fullMarks, thPass: th.passMarks, prFull: pr.fullMarks, prPass: pr.passMarks } : splitDefaults(paper.maxMarks, passPct)),
    creditHours: paper.creditHours,
    learningStandardIds: paperStandards(paper),
    ...sittingOf(paper),
  }
}

export interface PaperTotals {
  maxMarks: number
  passingMarks: number
  components?: ExamComponentDto[]
}

/** What a paper saves as: split papers store TH + PR parts and their sums. */
export function paperTotals(p: PaperDraft, labels: { theory: string; practical: string } = { theory: 'Theory', practical: 'Practical' }): PaperTotals {
  if (!p.split) return { maxMarks: p.full, passingMarks: p.pass }
  return {
    maxMarks: p.thFull + p.prFull,
    passingMarks: p.thPass + p.prPass,
    components: [
      { code: 'TH', label: labels.theory, fullMarks: p.thFull, passMarks: p.thPass },
      { code: 'PR', label: labels.practical, fullMarks: p.prFull, passMarks: p.prPass },
    ],
  }
}

export type PaperError = 'fullRange' | 'passOverFull' | 'partRange' | 'partPassOverFull' | 'sittingTimes' | 'sittingOutside'

const minutes = (t: string) => {
  const [h, m] = t.split(':').map(Number)
  return (h ?? 0) * 60 + (m ?? 0)
}

/** The same rules the backend applies (PAPER_SITTING_INVALID / _OUTSIDE_EXAM). */
export function sittingErrors(p: PaperSitting, exam?: { startDate: string; endDate: string }): PaperError[] {
  const out: PaperError[] = []
  const start = !!p.startTime
  const end = !!p.endTime
  if (start !== end || ((start || end) && !p.sittingDate) || (start && end && minutes(p.startTime as string) >= minutes(p.endTime as string))) out.push('sittingTimes')
  if (p.sittingDate && exam?.startDate && exam.endDate && (p.sittingDate < exam.startDate || p.sittingDate > exam.endDate)) out.push('sittingOutside')
  return out
}

const okInt = (n: number, min: number, max: number) => Number.isInteger(n) && n >= min && n <= max

export function paperErrors(p: PaperDraft, exam?: { startDate: string; endDate: string }): PaperError[] {
  const out: PaperError[] = []
  if (!p.split) {
    if (!okInt(p.full, 1, 1000)) out.push('fullRange')
    else if (!okInt(p.pass, 0, 1000) || p.pass > p.full) out.push('passOverFull')
  } else {
    if (!okInt(p.thFull, 1, 1000) || !okInt(p.prFull, 1, 1000)) out.push('partRange')
    if (!okInt(p.thPass, 0, 1000) || !okInt(p.prPass, 0, 1000) || p.thPass > p.thFull || p.prPass > p.prFull) out.push('partPassOverFull')
  }
  return [...out, ...sittingErrors(p, exam)]
}

/** Exam grades no paper is taught in. */
export function gradesWithoutPaper(papers: readonly Pick<PaperDraft, 'courseGrades'>[], grades: readonly string[]): string[] {
  const covered = new Set(papers.flatMap((p) => p.courseGrades))
  return grades.filter((g) => !covered.has(g))
}

/** Papers no longer taught in any of the exam's grades (after a Draft's grades shrink). */
export function papersOutsideGrades(papers: readonly PaperDraft[], grades: readonly string[]): PaperDraft[] {
  return papers.filter((p) => p.courseGrades.length > 0 && gradeFit(p.courseGrades, grades) === 'none')
}

export interface PaperUpdate {
  maxMarks?: number
  passingMarks?: number
  creditHours?: number
  /** null clears the field. */
  sittingDate?: string | null
  startTime?: string | null
  endTime?: string | null
}

export interface PaperDiff {
  create: PaperDraft[]
  update: Array<{ draft: PaperDraft; examCourseId: string; data: PaperUpdate }>
  remove: ExamCourseResponseDto[]
  /** Parts changed: PATCH drops `components` (B8), so the new paper is created first, then the old one deleted, carrying its learning standards. */
  replace: Array<{ draft: PaperDraft; old: ExamCourseResponseDto }>
}

function sameComponents(a: readonly ExamComponentDto[] | undefined, b: readonly ExamComponentDto[] | undefined): boolean {
  const norm = (c: readonly ExamComponentDto[] | undefined) => JSON.stringify((c ?? []).map((x) => [x.code, x.fullMarks, x.passMarks]))
  return norm(a) === norm(b)
}

export function diffPapers(saved: readonly ExamCourseResponseDto[], drafts: readonly PaperDraft[]): PaperDiff {
  const out: PaperDiff = { create: [], update: [], remove: [], replace: [] }
  const byId = new Map(saved.map((p) => [p.examCourseId, p]))
  const kept = new Set<string>()
  for (const d of drafts) {
    const old = d.examCourseId ? byId.get(d.examCourseId) : undefined
    if (!old) {
      out.create.push(d)
      continue
    }
    kept.add(old.examCourseId)
    const t = paperTotals(d)
    if (!sameComponents(old.components, t.components)) {
      out.replace.push({ draft: { ...d, learningStandardIds: paperStandards(old) }, old })
      continue
    }
    const data: PaperUpdate = {}
    if (t.maxMarks !== old.maxMarks) data.maxMarks = t.maxMarks
    if (t.passingMarks !== old.passingMarks) data.passingMarks = t.passingMarks
    if (d.creditHours !== undefined && d.creditHours !== old.creditHours) data.creditHours = d.creditHours
    const was = sittingOf(old)
    for (const f of ['sittingDate', 'startTime', 'endTime'] as const) if ((d[f] || undefined) !== was[f]) data[f] = d[f] || null
    if (Object.keys(data).length) out.update.push({ draft: d, examCourseId: old.examCourseId, data })
  }
  for (const p of saved) if (!kept.has(p.examCourseId)) out.remove.push(p)
  return out
}

/** Copy-from source: this year's most recent exam sharing a grade, preferring the same type. */
export function pickCopySource<E extends Pick<ExamResponseDto, 'examId' | 'examType' | 'startDate' | 'gradeLevels'>>(
  exams: readonly E[],
  grades: readonly string[],
  type: string,
  excludeId?: string,
): E | undefined {
  const g = new Set(grades)
  const candidates = exams
    .filter((e) => e.examId !== excludeId && (e.gradeLevels ?? []).some((x) => g.has(x)))
    .sort((a, b) => b.startDate.localeCompare(a.startDate))
  return candidates.find((e) => e.examType === type) ?? candidates[0]
}

/** The source exam's papers whose course is still eligible, as new drafts. */
export function papersFromSource(source: readonly ExamCourseResponseDto[], eligible: readonly EligibleCourse[], passPct: number): PaperDraft[] {
  const ok = new Map(eligible.map((e) => [e.course.courseId, e.course]))
  return source
    .filter((p) => ok.has(p.courseId))
    .map((p) => {
      const d = paperDraftFromSaved(p, ok.get(p.courseId), passPct)
      return { ...d, key: `new:${p.courseId}`, examCourseId: undefined, learningStandardIds: undefined, sittingDate: undefined, startTime: undefined, endTime: undefined }
    })
}

export type MarkPresetId = 'ecd_50' | 'std_100' | 'split_75_25'

export interface MarkPreset {
  id: MarkPresetId
  split: boolean
  full: number
  pass: number
  thFull: number
  thPass: number
  prFull: number
  prPass: number
}

export const MARK_PRESETS: Record<MarkPresetId, MarkPreset> = {
  ecd_50: { id: 'ecd_50', split: false, full: 50, pass: 20, thFull: 38, thPass: 15, prFull: 12, prPass: 5 },
  std_100: { id: 'std_100', split: false, full: 100, pass: 40, thFull: 75, thPass: 30, prFull: 25, prPass: 10 },
  split_75_25: { id: 'split_75_25', split: true, full: 100, pass: 36, thFull: 75, thPass: 27, prFull: 25, prPass: 9 },
}

export function applyMarksToPaper(
  p: PaperDraft,
  marks: { split?: boolean; full: number; pass: number; thFull?: number; thPass?: number; prFull?: number; prPass?: number },
  hasMarks: boolean,
): PaperDraft {
  if (hasMarks) return p
  if (marks.split) {
    const thFull = marks.thFull ?? Math.round(marks.full * 0.75)
    const prFull = marks.prFull ?? marks.full - thFull
    return {
      ...p,
      split: true,
      full: thFull + prFull,
      pass: (marks.thPass ?? 0) + (marks.prPass ?? 0),
      thFull,
      thPass: marks.thPass ?? 0,
      prFull,
      prPass: marks.prPass ?? 0,
    }
  }
  return { ...p, split: false, full: marks.full, pass: marks.pass }
}

/** Primary grade band for a paper based on the exam grades it sits. */
export function paperBand(courseGrades: readonly string[], examGrades: readonly string[]): GradeGroup {
  const sat = sittingGrades(courseGrades, examGrades)
  const first = sat[0] ?? courseGrades[0] ?? ''
  return first ? gradeGroupOf(first) : 'other'
}

const BAND_ORDER: readonly GradeGroup[] = ['pre', 'g1_5', 'g6_8', 'g9plus', 'other']

export function groupPapersByBand(papers: readonly PaperDraft[], examGrades: readonly string[]): Array<{ band: GradeGroup; papers: PaperDraft[] }> {
  const map = new Map<GradeGroup, PaperDraft[]>()
  for (const p of papers) {
    const b = paperBand(p.courseGrades, examGrades)
    map.set(b, [...(map.get(b) ?? []), p])
  }
  return BAND_ORDER.filter((b) => map.has(b)).map((band) => ({ band, papers: map.get(band) ?? [] }))
}

export interface PaperOverlap {
  a: PaperDraft
  b: PaperDraft
  date: string
  sharedGrades: string[]
}

/** Two papers overlap when they sit on the same day, share at least one exam grade, and their time windows cross. */
export function findPaperOverlaps(papers: readonly PaperDraft[], examGrades: readonly string[]): PaperOverlap[] {
  const out: PaperOverlap[] = []
  for (let i = 0; i < papers.length; i++) {
    const a = papers[i]!
    if (!a.sittingDate || !a.startTime || !a.endTime) continue
    const aStart = minutes(a.startTime)
    const aEnd = minutes(a.endTime)
    if (aStart >= aEnd) continue
    const aGrades = new Set(sittingGrades(a.courseGrades, examGrades))
    for (let j = i + 1; j < papers.length; j++) {
      const b = papers[j]!
      if (b.sittingDate !== a.sittingDate || !b.startTime || !b.endTime) continue
      const bStart = minutes(b.startTime)
      const bEnd = minutes(b.endTime)
      if (bStart >= bEnd) continue
      if (aStart < bEnd && bStart < aEnd) {
        const shared = sittingGrades(b.courseGrades, examGrades).filter((g) => aGrades.has(g))
        if (shared.length > 0) out.push({ a, b, date: a.sittingDate, sharedGrades: shared })
      }
    }
  }
  return out
}

export interface PaperSittingWarning {
  code: 'PAPER_OVERLAP' | 'PAPER_NOT_SCHOOL_DAY' | 'PAPER_OUTSIDE_SHIFT_HOURS'
  detail?: string
}

export function paperSittingWarnings(
  p: PaperDraft,
  ctx: {
    examGrades: readonly string[]
    overlaps: readonly PaperOverlap[]
    calendarDays?: ReadonlyMap<string, { isInstructionalDay: boolean; name?: string; reason?: string }>
    shifts?: ReadonlyArray<{ startTime?: string; endTime?: string; gradeLevels?: string[] }>
  },
): PaperSittingWarning[] {
  const out: PaperSittingWarning[] = []
  if (!p.sittingDate) return out
  const cal = ctx.calendarDays?.get(p.sittingDate)
  if (cal && !cal.isInstructionalDay) {
    out.push({ code: 'PAPER_NOT_SCHOOL_DAY', detail: cal.name ?? cal.reason })
  }
  const clash = ctx.overlaps.find((o) => o.a.key === p.key || o.b.key === p.key)
  if (clash) {
    const other = clash.a.key === p.key ? clash.b.courseName : clash.a.courseName
    out.push({ code: 'PAPER_OVERLAP', detail: other })
  }
  if (p.startTime && p.endTime && ctx.shifts && ctx.shifts.length > 0) {
    const sat = sittingGrades(p.courseGrades, ctx.examGrades)
    const matching = ctx.shifts.filter((s) => s.startTime && s.endTime && (!s.gradeLevels?.length || sat.some((g) => s.gradeLevels!.includes(g))))
    if (matching.length > 0) {
      const sMin = minutes(p.startTime)
      const eMin = minutes(p.endTime)
      const fitsAny = matching.some((s) => sMin >= minutes(s.startTime!) && eMin <= minutes(s.endTime!))
      if (!fitsAny) out.push({ code: 'PAPER_OUTSIDE_SHIFT_HOURS' })
    }
  }
  return out
}

/** Auto-suggest sittings: one paper per day per grade band across instructional days (falling back to all exam days). */
export function autoSuggestSittings(
  papers: readonly PaperDraft[],
  exam: { startDate: string; endDate: string; grades: readonly string[] },
  opts: {
    calendarDays?: ReadonlyMap<string, { isInstructionalDay: boolean }>
    shifts?: ReadonlyArray<{ startTime?: string; endTime?: string; gradeLevels?: string[] }>
  } = {},
): PaperDraft[] {
  if (!exam.startDate || !exam.endDate || exam.endDate < exam.startDate) return [...papers]
  const allDays = examDays(exam.startDate, exam.endDate)
  if (allDays.length === 0) return [...papers]
  const schoolDays = allDays.filter((d) => opts.calendarDays?.get(d)?.isInstructionalDay !== false)
  const pool = schoolDays.length > 0 ? schoolDays : allDays

  const defaultWindowFor = (p: PaperDraft): { startTime: string; endTime: string } => {
    const sat = sittingGrades(p.courseGrades, exam.grades)
    const shift = opts.shifts?.find((s) => s.startTime && s.endTime && (!s.gradeLevels?.length || sat.some((g) => s.gradeLevels!.includes(g))))
    if (shift?.startTime && shift?.endTime) return { startTime: shift.startTime, endTime: shift.endTime }
    return { startTime: '10:00', endTime: '13:00' }
  }

  const bandIndex = new Map<GradeGroup, number>()
  return papers.map((p) => {
    const band = paperBand(p.courseGrades, exam.grades)
    const idx = bandIndex.get(band) ?? 0
    bandIndex.set(band, idx + 1)
    const day = pool[idx % pool.length]!
    const win = defaultWindowFor(p)
    return { ...p, sittingDate: day, startTime: win.startTime, endTime: win.endTime }
  })
}

export interface TimetableCell {
  papers: PaperDraft[]
  hasClash: boolean
}

export interface TimetableRow {
  date: string
  cells: Record<GradeGroup, TimetableCell>
}

export function buildTimetableGrid(
  papers: readonly PaperDraft[],
  exam: { startDate: string; endDate: string; grades: readonly string[] },
  overlaps: readonly PaperOverlap[],
): { bands: GradeGroup[]; rows: TimetableRow[] } {
  const bandsPresent = new Set<GradeGroup>(exam.grades.map((g) => gradeGroupOf(g)))
  for (const p of papers) bandsPresent.add(paperBand(p.courseGrades, exam.grades))
  const bands = BAND_ORDER.filter((b) => bandsPresent.has(b))

  const satDays = [...new Set(papers.map((p) => p.sittingDate).filter((d): d is string => !!d))].sort()
  const days = exam.startDate && exam.endDate && exam.endDate >= exam.startDate ? examDays(exam.startDate, exam.endDate) : satDays
  const clashKeys = new Set(overlaps.flatMap((o) => [o.a.key, o.b.key]))

  const rows: TimetableRow[] = days.map((date) => {
    const cells = {} as Record<GradeGroup, TimetableCell>
    for (const b of bands) cells[b] = { papers: [], hasClash: false }
    for (const p of papers) {
      if (p.sittingDate !== date) continue
      const b = paperBand(p.courseGrades, exam.grades)
      if (!cells[b]) cells[b] = { papers: [], hasClash: false }
      cells[b].papers.push(p)
      if (clashKeys.has(p.key) || cells[b].papers.length > 1) cells[b].hasClash = true
    }
    return { date, cells }
  })
  return { bands, rows }
}
