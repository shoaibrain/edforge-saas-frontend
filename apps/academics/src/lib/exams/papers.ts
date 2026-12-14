/**
 * Exam papers in the form (plan §5.2 step 5): which courses can be papers,
 * a new paper's defaults, Theory/Practical splits, grade coverage, the
 * grade-fit rule (R28) and the save diff.
 */
import type { CourseResponseDto, ExamComponentDto, ExamCourseResponseDto, ExamResponseDto } from '@aibrains/shared-types'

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
