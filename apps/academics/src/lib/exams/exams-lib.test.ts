import { describe, expect, it } from 'vitest'
import type { CourseResponseDto, ExamCourseResponseDto, ExamResponseDto, ResultCardResponseDto } from '@aibrains/shared-types'
import { formatSchoolDate } from '@edforge/date-utils'
import { backStatus, heroSentence, nextStatus, stepOf, transitionCopyKey } from './status'
import { defaultTerm, endState, termById, examDateLines, examDays, examLength, findOverlaps, insideTerm, toTerms, whenNote, type Term } from './dates'
import { archetypePassPct, examGradeChoices, examGradeGroups, gradeListLabel, reportedAs } from './grades'
import { suggestExamName } from './name'
import { termOf } from './list-view'
import {
  applyMarksToPaper,
  autoSuggestSittings,
  buildTimetableGrid,
  diffPapers,
  eligibleCourses,
  findPaperOverlaps,
  gradeFit,
  gradesWithoutPaper,
  MARK_PRESETS,
  paperDraftFromCourse,
  paperErrors,
  paperSittingWarnings,
  papersFromSource,
  paperTotals,
  pickCopySource,
  sittingErrors,
  sittingGrades,
  splitDefaults,
} from './papers'
import { closeChecks, formRules, publishChecks, scheduleChecks, type ExamDraft } from './readiness'
import { cardLines, cardStats, ngReason, ngSubjects } from './cards'
import { deleteAllowed, examAbilities, type ExamPermissions } from './abilities'
import { validateExamDetailSearch, validateExamMarksSearch, validateExamsSearch } from './search'

const terms: Term[] = [
  { id: 't1', name: 'Term 1', sequence: 1, startDate: '2026-04-14', endDate: '2026-07-15' },
  { id: 't2', name: 'Term 2', sequence: 2, startDate: '2026-07-16', endDate: '2026-10-16' },
  { id: 't3', name: 'Term 3', sequence: 3, startDate: '2026-10-17', endDate: '2027-01-14', examStartDate: '2026-12-06', examEndDate: '2026-12-14' },
]
const exam = (o: Partial<ExamResponseDto>): ExamResponseDto =>
  ({ examId: 'x', examName: 'X', examType: 'terminal', status: 'draft', startDate: '2026-12-06', endDate: '2026-12-14', gradeLevels: ['9', '10'], version: 1, ...o }) as ExamResponseDto
const course = (o: Partial<CourseResponseDto>): CourseResponseDto =>
  ({ courseId: 'c', courseName: 'C', courseCode: 'C1', gradeLevels: ['9', '10'], credits: 4, isActive: true, ...o }) as CourseResponseDto

describe('status', () => {
  it('walks the five steps with one back-edge each for scheduled and in progress', () => {
    expect(stepOf('draft')).toBe(1)
    expect(stepOf('published')).toBe(5)
    expect(nextStatus('closed')).toBe('published')
    expect(nextStatus('published')).toBeNull()
    expect(backStatus('scheduled')).toBe('draft')
    expect(backStatus('in_progress')).toBe('scheduled')
    expect(backStatus('closed')).toBeNull()
    expect(transitionCopyKey('in_progress', 'closed')).toBe('examModule.confirm.in_progress_closed')
  })

  it('picks the hero sentence from status, generation and counts', () => {
    const today = '2026-12-14'
    expect(heroSentence(exam({ status: 'in_progress' }), { today }).key).toBe('inProgressToday')
    expect(heroSentence(exam({ status: 'in_progress' }), { today, marked: 3, expected: 10 })).toEqual({ key: 'inProgressTodayMarked', values: { date: '2026-12-14', marked: 3, expected: 10 } })
    expect(heroSentence(exam({ status: 'closed', resultGenerationStatus: 'failed' }), { today }).key).toBe('closedFailed')
    expect(heroSentence(exam({ status: 'closed', resultGenerationStatus: 'generated' }), { today, cardCount: 32 })).toEqual({ key: 'closedReady', values: { count: 32 } })
    expect(heroSentence(exam({ status: 'closed', resultGenerationStatus: 'pending' }), { today }).key).toBe('closedPending')
  })

  it('dates a published exam by its publish time, read in the school zone, never by the UTC day', () => {
    // 22:11 UTC on 5 Dec 2026 is already 6 Dec (20 Mangsir 2083) in Kathmandu.
    const today = '2026-12-14'
    const at = '2026-12-05T22:11:00.000Z'
    const s = heroSentence(exam({ status: 'published', publishedAt: at, updatedAt: '2026-12-07T09:00:00.000Z' } as Partial<ExamResponseDto>), { today })
    expect(s).toEqual({ key: 'published', values: { date: at } })
    expect(formatSchoolDate(s.values.date as string, 'medium', { calendar: 'bikram_sambat', timeZone: 'Asia/Kathmandu', language: 'en' })).toBe(formatSchoolDate('2026-12-06', 'medium', { calendar: 'bikram_sambat', language: 'en' }))
    expect(formatSchoolDate(s.values.date as string, 'medium', { calendar: 'bikram_sambat', timeZone: 'Asia/Kathmandu', language: 'en' })).toMatch(/^20 Mangsir/)
    expect(heroSentence(exam({ status: 'published', updatedAt: at }), { today }).values.date).toBe(at)
  })
})

describe('dates', () => {
  it('sorts terms and defaults to the term containing today, else the next', () => {
    const sorted = toTerms([{ termId: 'b', name: 'B', sequence: 2, startDate: '2026-07-16', endDate: '2026-10-16' } as never, { termId: 'a', name: 'A', sequence: 1, startDate: '2026-04-14', endDate: '2026-07-15' } as never])
    expect(sorted.map((t) => t.id)).toEqual(['a', 'b'])
    expect(defaultTerm(terms, '2026-11-28')?.id).toBe('t3')
    expect(defaultTerm(terms, '2026-01-01')?.id).toBe('t1')
  })

  it('lists a term once when the school has two periods with the same name and dates (#1194)', () => {
    const final = { name: 'Final Term', sequence: 3, startDate: '2026-11-01', endDate: '2026-12-20' }
    const list = toTerms([{ termId: 'x', ...final } as never, { termId: 'y', ...final } as never, { termId: 'z', ...final, name: 'Final Term', startDate: '2026-12-21', endDate: '2027-01-10' } as never])
    expect(list.map((t) => t.id)).toEqual(['x', 'z'])
  })

  it('keeps an exam saved on the folded duplicate in its term view and count (#1201)', () => {
    const final = { name: 'Final Term', sequence: 3, startDate: '2026-11-01', endDate: '2026-12-20' }
    const list = toTerms([{ termId: 'x', ...final } as never, { termId: 'y', ...final } as never])
    expect(list).toHaveLength(1)
    expect(termById(list, 'y')?.id).toBe('x')
    expect(termOf({ termId: 'y', startDate: '2026-02-01' }, list)?.id).toBe('x')
    expect(termOf({ termId: 'x', startDate: '2026-02-01' }, list)?.id).toBe('x')
  })

  it('folds a duplicate whose name differs only in case or spaces, and orders terms by date when a sequence is wrong (#1201)', () => {
    const list = toTerms([
      { termId: 'f1', name: 'Final Term', sequence: 1, startDate: '2026-11-01', endDate: '2026-12-20' } as never,
      { termId: 'a', name: 'First Term', sequence: 1, startDate: '2026-04-14', endDate: '2026-07-15' } as never,
      { termId: 'b', name: 'Second Term', sequence: 2, startDate: '2026-07-16', endDate: '2026-10-31' } as never,
      { termId: 'f2', name: 'final term ', sequence: 3, startDate: '2026-11-01', endDate: '2026-12-20' } as never,
    ])
    expect(list.map((t) => [t.id, t.order])).toEqual([['a', 1], ['b', 2], ['f1', 3]])
    expect(termById(list, 'f2')?.id).toBe('f1')
  })

  it('keeps the sequence as the order while it rises with the dates', () => {
    const list = toTerms([{ termId: 'a', name: 'A', sequence: 1, startDate: '2026-04-14', endDate: '2026-07-15' } as never, { termId: 'c', name: 'C', sequence: 3, startDate: '2026-10-17', endDate: '2027-01-14' } as never])
    expect(list.map((t) => t.order)).toEqual([1, 3])
  })

  it('checks a range against the term and counts both ends', () => {
    expect(insideTerm('2026-12-06', '2026-12-14', terms[2]!)).toBe(true)
    expect(insideTerm('2026-10-10', '2026-10-20', terms[2]!)).toBe(false)
    expect(examLength('2026-12-06', '2026-12-14')).toBe(9)
  })

  it('says ends today only on the last day itself: before, on and after the end date (#976 QA P1-7)', () => {
    expect(endState('2026-11-30', '2026-11-28')).toBe('ends')
    expect(endState('2026-11-28', '2026-11-28')).toBe('endsToday')
    expect(endState('2026-08-14', '2026-11-28')).toBe('ended')
    expect(endState('2026-11-28T00:00:00.000Z', '2026-11-28')).toBe('endsToday')
  })

  it('notes ends today, ended and starts soon', () => {
    expect(whenNote(exam({ status: 'in_progress', endDate: '2026-11-28' }), '2026-11-28')).toEqual({ kind: 'endsToday' })
    expect(whenNote(exam({ status: 'in_progress', endDate: '2026-11-25' }), '2026-11-28')).toEqual({ kind: 'ended', days: 3 })
    expect(whenNote(exam({ status: 'scheduled', startDate: '2026-12-02' }), '2026-11-28')).toEqual({ kind: 'inDays', days: 4 })
    expect(whenNote(exam({ status: 'closed' }), '2026-11-28')).toBeNull()
  })

  it('finds overlapping exams that share a grade', () => {
    const others = [exam({ examId: 'a', gradeLevels: ['9'], startDate: '2026-12-10', endDate: '2026-12-12' }), exam({ examId: 'b', gradeLevels: ['5'], startDate: '2026-12-10', endDate: '2026-12-12' }), exam({ examId: 'c', gradeLevels: ['9'], startDate: '2026-12-20', endDate: '2026-12-22' })]
    expect(findOverlaps({ startDate: '2026-12-06', endDate: '2026-12-14', gradeLevels: ['9', '10'] }, others).map((e) => e.examId)).toEqual(['a'])
  })

  it('formats BS ranges through the shared converter with AD beneath', () => {
    const bs = examDateLines('2026-12-06', '2026-12-14', 'bikram_sambat', 'en')
    expect(bs.primary).toMatch(/Mangsir|Poush/)
    expect(bs.secondary).toMatch(/Dec/)
    expect(examDateLines('2026-12-06', '2026-12-14', 'gregorian', 'en').secondary).toBeNull()
  })
})

describe('grades', () => {
  it('keeps custom school codes exactly as stored, with labels', () => {
    const choices = examGradeChoices(['NUR', 'LKG', '1', '2', 'KG-X', '9', '10', '9'])
    expect(choices.map((c) => c.value)).toEqual(['NUR', 'LKG', '1', '2', 'KG-X', '9', '10'])
    expect(choices.find((c) => c.value === 'KG-X')?.label).toBe('KG-X')
    expect(choices.find((c) => c.value === '9')?.label).toBe('Grade 9')
    expect(examGradeGroups(choices).map((g) => g.group)).toEqual(['pre', 'g1_5', 'g9plus', 'other'])
  })

  it('collapses runs of numbered grades', () => {
    expect(gradeListLabel(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'])).toBe('1–10')
    expect(gradeListLabel(['10', '9'])).toBe('9, 10')
    expect(gradeListLabel(['LKG', '1', '2', '3'], [], (c) => c)).toBe('LKG, 1–3')
  })

  it('names the IEMIS code only for IEMIS archetypes and only when it differs', () => {
    expect(reportedAs('NUR', 'PABSON')).toBe('ECD')
    expect(reportedAs('LKG', 'PABSON')).toBe('PPC')
    expect(reportedAs('9', 'PABSON')).toBeNull()
    expect(reportedAs('NUR', 'GENERIC')).toBeNull()
    expect(archetypePassPct('PABSON')).toBe(35)
    expect(archetypePassPct(null)).toBe(32)
  })
})

describe('name', () => {
  const words = { ordinals: ['First', 'Second', 'Third', 'Fourth'], typeLabel: 'Terminal Exam' }
  it('suggests an ordinal terminal name and never repeats one', () => {
    expect(suggestExamName({ type: 'terminal', term: terms[1], existing: [], words })).toBe('Second Terminal Exam')
    expect(suggestExamName({ type: 'terminal', term: terms[1], existing: ['second terminal exam'], words })).toBe('Second Terminal Exam (2)')
    expect(suggestExamName({ type: 'final', yearLabel: '2083', existing: [], words: { ...words, typeLabel: 'Final Exam' } })).toBe('Final Exam 2083')
  })
  it('names a terminal by the term chosen, not by a wrong stored sequence (#1201 EX-002)', () => {
    const final = { id: 'f', name: 'Final Term', sequence: 1, order: 3, startDate: '2026-11-01', endDate: '2026-12-20' }
    expect(suggestExamName({ type: 'terminal', term: final, existing: [], words })).toBe('Third Terminal Exam')
    expect(suggestExamName({ type: 'terminal', term: { ...final, order: 1 }, existing: [], words })).toBe('First Terminal Exam')
  })
})

describe('papers', () => {
  it('offers active courses taught in the exam grades, full fit first, not already added', () => {
    const list = eligibleCourses(
      [course({ courseId: 'a', courseName: 'Maths' }), course({ courseId: 'b', courseName: 'Opt', gradeLevels: ['10'] }), course({ courseId: 'c', gradeLevels: ['5'] }), course({ courseId: 'd', isActive: false }), course({ courseId: 'e' })],
      ['9', '10'],
      [{ courseId: 'e' }],
    )
    expect(list.map((c) => [c.course.courseId, c.fit])).toEqual([['a', 'full'], ['b', 'partial']])
    expect(gradeFit(['9'], ['9', '10'])).toBe('partial')
  })

  it('defaults a new paper from the course and the archetype pass %', () => {
    const p = paperDraftFromCourse(course({ courseId: 'a', credits: 5 }), 35)
    expect(p).toMatchObject({ full: 100, pass: 35, creditHours: 5, split: false })
    expect(splitDefaults(100, 35)).toEqual({ thFull: 75, thPass: 27, prFull: 25, prPass: 9 })
    expect(paperTotals({ ...p, split: true })).toEqual({ maxMarks: 100, passingMarks: 36, components: [{ code: 'TH', label: 'Theory', fullMarks: 75, passMarks: 27 }, { code: 'PR', label: 'Practical', fullMarks: 25, passMarks: 9 }] })
    expect(paperErrors({ ...p, pass: 120 })).toEqual(['passOverFull'])
    expect(paperErrors({ ...p, split: true, thPass: 80 })).toEqual(['partPassOverFull'])
    expect(gradesWithoutPaper([p], ['9', '10', '8'])).toEqual(['8'])
  })

  it('diffs papers: create, patch, remove, and replace (create first) when parts change', () => {
    const saved = [
      { examCourseId: 'p1', courseId: 'a', maxMarks: 100, passingMarks: 35, learningStandardIds: ['ls'] },
      { examCourseId: 'p2', courseId: 'b', maxMarks: 100, passingMarks: 35 },
      { examCourseId: 'p3', courseId: 'c', maxMarks: 100, passingMarks: 35 },
    ] as ExamCourseResponseDto[]
    const base = paperDraftFromCourse(course({ courseId: 'a' }), 35)
    const drafts = [
      { ...base, key: 'p1', examCourseId: 'p1', split: true },
      { ...paperDraftFromCourse(course({ courseId: 'b' }), 35), key: 'p2', examCourseId: 'p2', pass: 40 },
      paperDraftFromCourse(course({ courseId: 'd' }), 35),
    ]
    const d = diffPapers(saved, drafts)
    expect(d.replace.map((r) => [r.old.examCourseId, r.draft.learningStandardIds])).toEqual([['p1', ['ls']]])
    expect(d.update).toEqual([{ draft: drafts[1], examCourseId: 'p2', data: { passingMarks: 40, creditHours: 4 } }])
    expect(d.create.map((c) => c.courseId)).toEqual(['d'])
    expect(d.remove.map((r) => r.examCourseId)).toEqual(['p3'])
  })

  it('picks the most recent overlapping exam as copy source, same type first', () => {
    const exams = [exam({ examId: 'a', examType: 'unit_test', startDate: '2026-11-01' }), exam({ examId: 'b', examType: 'terminal', startDate: '2026-08-01' }), exam({ examId: 'c', gradeLevels: ['5'], startDate: '2026-11-20' })]
    expect(pickCopySource(exams, ['9'], 'terminal')?.examId).toBe('b')
    expect(pickCopySource(exams, ['9'], 'final')?.examId).toBe('a')
    const copied = papersFromSource([{ examCourseId: 'p', courseId: 'a', maxMarks: 80, passingMarks: 28 } as ExamCourseResponseDto], [{ course: course({ courseId: 'a' }), fit: 'full' }], 35)
    expect(copied[0]).toMatchObject({ key: 'new:a', full: 80, pass: 28, examCourseId: undefined })
  })
})

describe('papers by grade and their sitting (#1743)', () => {
  it('a paper is sat by the exam grades its course is taught in', () => {
    expect(sittingGrades(['6', '7'], ['1', '6', '7', '8'])).toEqual(['6', '7'])
    expect(sittingGrades([], ['1', '2'])).toEqual(['1', '2'])
  })

  it('copies papers taught in only some grades, without the source sitting', () => {
    const copied = papersFromSource(
      [{ examCourseId: 'p', courseId: 'a', maxMarks: 75, passingMarks: 27, sittingDate: '2026-07-08', startTime: '06:00', endTime: '09:00' } as unknown as ExamCourseResponseDto],
      [{ course: course({ courseId: 'a', gradeLevels: ['6', '7'] }), fit: 'partial' }],
      35,
    )
    expect(copied[0]).toMatchObject({ courseId: 'a', sittingDate: undefined, startTime: undefined })
  })

  it('checks the sitting like the backend', () => {
    const ex = { startDate: '2027-01-05', endDate: '2027-01-14' }
    expect(sittingErrors({ sittingDate: '2027-01-06', startTime: '06:00', endTime: '09:00' }, ex)).toEqual([])
    expect(sittingErrors({ sittingDate: '2027-01-06', startTime: '06:00' }, ex)).toEqual(['sittingTimes'])
    expect(sittingErrors({ startTime: '06:00', endTime: '09:00' }, ex)).toEqual(['sittingTimes'])
    expect(sittingErrors({ sittingDate: '2027-01-06', startTime: '09:00', endTime: '06:00' }, ex)).toEqual(['sittingTimes'])
    expect(sittingErrors({ sittingDate: '2027-01-20' }, ex)).toEqual(['sittingOutside'])
    expect(examDays('2027-01-05', '2027-01-07')).toEqual(['2027-01-05', '2027-01-06', '2027-01-07'])
  })

  it('patches a changed sitting and clears a removed one with null', () => {
    const saved = [{ examCourseId: 'p1', courseId: 'a', maxMarks: 100, passingMarks: 35, creditHours: 4, sittingDate: '2027-01-06', startTime: '06:00', endTime: '09:00' }] as unknown as ExamCourseResponseDto[]
    const base = { ...paperDraftFromCourse(course({ courseId: 'a' }), 35), key: 'p1', examCourseId: 'p1' }
    expect(diffPapers(saved, [{ ...base, sittingDate: '2027-01-07', startTime: '06:00', endTime: '09:00' }]).update[0]?.data).toEqual({ sittingDate: '2027-01-07' })
    expect(diffPapers(saved, [{ ...base }]).update[0]?.data).toEqual({ sittingDate: null, startTime: null, endTime: null })
  })
})

describe('readiness', () => {
  const draft: ExamDraft = { name: 'Mid-term', type: 'terminal', termId: 't3', grades: ['9'], startDate: '2026-12-06', endDate: '2026-12-14', papers: [] }
  const ctx = { term: terms[2], pattern: ['terminal', 'final'], hasDefaultPolicy: true }
  it('lets a draft save without papers but not schedule', () => {
    const r = formRules(draft, ctx)
    expect(r.saveBlocked).toBe(false)
    expect(r.scheduleBlocked).toBe(true)
    expect(r.firstBlocking?.id).toBe('papers')
  })
  it('warns on a name another exam has, without blocking (#1201 EX-003)', () => {
    const r = formRules(draft, { ...ctx, duplicateName: true })
    expect(r.checks.find((c) => c.id === 'duplicate')).toMatchObject({ status: 'warn', key: 'duplicateName' })
    expect(r.saveBlocked).toBe(false)
    expect(r.firstBlocking?.id).toBe('papers')
    expect(formRules(draft, ctx).checks.some((c) => c.id === 'duplicate')).toBe(false)
  })
  it('blocks saving a name over 200 characters (#1201 EX-006)', () => {
    expect(formRules({ ...draft, name: 'x'.repeat(201) }, ctx).saveBlocked).toBe(true)
    expect(formRules({ ...draft, name: 'x'.repeat(200) }, ctx).saveBlocked).toBe(false)
  })
  it('blocks saving with dates outside the term or a bad paper', () => {
    expect(formRules({ ...draft, startDate: '2026-10-01' }, ctx).saveBlocked).toBe(true)
    const paper = { ...paperDraftFromCourse(course({ courseId: 'a', gradeLevels: ['9'] }), 35), pass: 200 }
    expect(formRules({ ...draft, papers: [paper] }, ctx).saveBlocked).toBe(true)
    expect(formRules({ ...draft, papers: [{ ...paper, pass: 35 }] }, ctx).scheduleBlocked).toBe(false)
    expect(formRules({ ...draft, papers: [{ ...paper, pass: 35 }] }, { ...ctx, hasDefaultPolicy: false }).firstBlocking?.id).toBe('policy')
  })
  it('gives the lifecycle sheets their blocking reasons', () => {
    expect(scheduleChecks({ papers: 0, uncoveredGrades: 0, datesInTerm: true, hasDefaultPolicy: true }).reasonKey).toBe('noPapers')
    expect(closeChecks({ unmarkedPapers: 3, hasDefaultPolicy: true, papers: 4 }).blocked).toBe(false)
    expect(publishChecks({ generation: 'generated', draftCards: 10, withNg: 2, isFinal: true }).reasonKey).toBe('finalWaits')
    expect(publishChecks({ generation: 'pending', draftCards: null, withNg: null, isFinal: false }).reasonKey).toBe('waitingCards')
  })
})

describe('cards', () => {
  const cs = (o: Record<string, unknown>) => ({ courseId: 'c', examCourseId: 'e', courseName: 'Maths', rawScore: 60, maxMarks: 100, grade: 'B', gpa: 3, isPassing: true, ...o })
  const card = (o: Partial<ResultCardResponseDto>): ResultCardResponseDto =>
    ({ cardId: 'k', enrollmentId: 'e', studentId: 's', courseScores: [cs({})], totalScore: 60, totalMaxMarks: 100, termGpa: 3, overallGrade: 'B', status: 'draft', isTerminalExam: false, version: 1, ...o }) as ResultCardResponseDto
  it('counts NG and averages GPA without NG students; null for an incomplete set', () => {
    const cards = [card({ termGpa: 3.2, classTeacherRemark: 'Good' }), card({ termGpa: 2.8 }), card({ courseScores: [cs({ grade: 'NG', isTerminalFail: true })], termGpa: 0 })]
    expect(cardStats(cards, 'letter_gpa')).toMatchObject({ total: 3, gradedAll: 2, withNg: 1, avgGpa: 3, noRemark: 2 })
    expect(cardStats(null, 'letter_gpa')).toBeNull()
  })
  it('describes NG subjects and lines', () => {
    const c = card({ courseScores: [cs({ notGraded: true, grade: 'NG' }), cs({ courseId: 'd', grade: 'NG', isTerminalFail: true, components: [{ code: 'TH', label: 'Theory', fullMarks: 75, passMarks: 27, obtained: 20, pass: false }] })] })
    expect(ngSubjects(c)).toHaveLength(2)
    expect(ngReason(c.courseScores[0]!)).toEqual({ key: 'absent' })
    expect(ngReason(c.courseScores[1]!)).toEqual({ key: 'part', part: 'Theory', obtained: 20, pass: 27 })
    expect(cardLines(c)[0]).toMatchObject({ grade: 'AB', absent: true, ng: true })
  })
})

describe('abilities', () => {
  const none: ExamPermissions = { view: true, create: false, edit: false, transition: false, delete: false, enterMarks: false, viewCards: false, editCards: false, publishCards: false }
  const all: ExamPermissions = { view: true, create: true, edit: true, transition: true, delete: true, enterMarks: true, viewCards: true, editCards: true, publishCards: true }
  it('matrix: read-only, admin by status, teacher own papers', () => {
    expect(examAbilities({ can: none, status: 'draft' }).readOnly).toBe(true)
    expect(examAbilities({ can: all, status: 'in_progress' }).edit).toBe(false)
    expect(examAbilities({ can: all, status: 'scheduled' }).edit).toBe(true)
    expect(examAbilities({ can: all, status: 'closed' }).delete).toBe(false)
    const teacher = examAbilities({ can: { ...none, enterMarks: true }, status: 'in_progress', mine: new Set(['c1']) })
    expect(teacher.enterMarks('c1')).toBe(true)
    expect(teacher.enterMarks('c2')).toBe(false)
    expect(examAbilities({ can: all, status: 'scheduled' }).enterMarks('c1')).toBe(false)
    expect(deleteAllowed('scheduled', null)).toBe(false)
    expect(deleteAllowed('scheduled', 0)).toBe(true)
  })
})

describe('search', () => {
  it('drops unknown values', () => {
    expect(validateExamsSearch({ stage: 'in_progress', page: '2', q: 'Mid' })).toEqual({ stage: 'in_progress', year: undefined, sel: undefined })
    expect(validateExamsSearch({ stage: 'nope' })).toEqual({ stage: undefined, year: undefined, sel: undefined })
    expect(validateExamsSearch({ flag: 'ready' }).stage).toBe('closed')
    expect(validateExamDetailSearch({ tab: 'cards', paper: 7 })).toMatchObject({ tab: undefined, paper: undefined })
    expect(validateExamMarksSearch({ paper: 'p1', grade: '8', section: 9 })).toEqual({ paper: 'p1', grade: '8', section: undefined })
    expect(validateExamMarksSearch({ paper: 'p1', bring: 'sheet' })).toMatchObject({ paper: 'p1', bring: 'sheet' })
    expect(validateExamMarksSearch({ paper: 'p1', bring: 'photo' }).bring).toBeUndefined()
  })
})

describe('exam setup redesign helpers (#1154)', () => {
  it('auto-generates exam name with grade suffix and per-term unit count, omitting suffix for whole school', () => {
    const words = { ordinals: ['First', 'Second', 'Third', 'Fourth'], typeLabel: 'Terminal Exam' }
    expect(suggestExamName({ type: 'terminal', term: terms[2], existing: [], words, gradeSuffix: 'Grades 9–10', isWholeSchool: false })).toBe('Third Terminal Exam – Grades 9–10')
    expect(suggestExamName({ type: 'terminal', term: terms[1], existing: [], words, gradeSuffix: 'Grades 1–10', isWholeSchool: true })).toBe('Second Terminal Exam')
    expect(
      suggestExamName({
        type: 'unit_test',
        term: terms[0],
        existing: [],
        words: { ordinals: words.ordinals, typeLabel: 'Unit Test' },
        gradeSuffix: 'Grades 4–8',
        isWholeSchool: false,
        termTypeCount: 1,
      }),
    ).toBe('Unit Test 2 – Grades 4–8')
  })

  it('applies presets only to papers without marks', () => {
    const p = paperDraftFromCourse(course({ courseId: 'a' }), 35)
    expect(applyMarksToPaper(p, MARK_PRESETS.ecd_50, false)).toMatchObject({ split: false, full: 50, pass: 20 })
    expect(applyMarksToPaper(p, MARK_PRESETS.split_75_25, false)).toMatchObject({ split: true, thFull: 75, prFull: 25 })
    expect(applyMarksToPaper(p, MARK_PRESETS.ecd_50, true)).toMatchObject({ full: 100, pass: 35 })
  })

  it('detects paper overlaps, non-school-day warnings, shift hours, and builds timetable grid', () => {
    const math = { ...paperDraftFromCourse(course({ courseId: 'm', courseName: 'Math', gradeLevels: ['9', '10'] }), 35), sittingDate: '2026-12-06', startTime: '10:00', endTime: '12:00' }
    const sci = { ...paperDraftFromCourse(course({ courseId: 's', courseName: 'Science', gradeLevels: ['9', '10'] }), 35), sittingDate: '2026-12-06', startTime: '11:00', endTime: '13:00' }
    const overlaps = findPaperOverlaps([math, sci], ['9', '10'])
    expect(overlaps).toHaveLength(1)
    expect(overlaps[0]!.sharedGrades).toEqual(['9', '10'])

    const cal = new Map([['2026-12-06', { isInstructionalDay: false, name: 'Saturday' }]])
    const warnings = paperSittingWarnings(math, {
      examGrades: ['9', '10'],
      overlaps,
      calendarDays: cal,
      shifts: [{ startTime: '07:00', endTime: '11:00', gradeLevels: ['9', '10'] }],
    })
    expect(warnings.map((w) => w.code)).toEqual(['PAPER_NOT_SCHOOL_DAY', 'PAPER_OVERLAP', 'PAPER_OUTSIDE_SHIFT_HOURS'])

    const grid = buildTimetableGrid([math, sci], { startDate: '2026-12-06', endDate: '2026-12-07', grades: ['9', '10'] }, overlaps)
    expect(grid.bands).toEqual(['g9plus'])
    expect(grid.rows[0]!.cells.g9plus.hasClash).toBe(true)

    const suggested = autoSuggestSittings([math, sci], { startDate: '2026-12-06', endDate: '2026-12-08', grades: ['9', '10'] }, {
      calendarDays: new Map([
        ['2026-12-06', { isInstructionalDay: false }],
        ['2026-12-07', { isInstructionalDay: true }],
        ['2026-12-08', { isInstructionalDay: true }],
      ]),
    })
    expect(suggested.map((p) => p.sittingDate)).toEqual(['2026-12-07', '2026-12-08'])
    expect(findPaperOverlaps(suggested, ['9', '10'])).toHaveLength(0)
  })
})
