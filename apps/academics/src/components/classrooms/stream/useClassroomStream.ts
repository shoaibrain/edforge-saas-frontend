import { useEffect, useMemo, useState } from 'react'
import { useQueries } from '@tanstack/react-query'
import type { ExamCourseResponseDto, ExamResponseDto, SectionResponseDto } from '@aibrains/shared-types'
import { addIsoDays, schoolDayOf, useSchoolSettings } from '@edforge/date-utils'
import { readApiError } from '@edforge/api-client'
import { getSectionAttendanceRange, getStudentSectionAttendance } from '../../../services/academics.service'
import { useAllSchoolSections, useSectionRoster, useStudentSections } from '../../../hooks/useSections'
import { useClassworkItems } from '../../../hooks/useClasswork'
import { useSchoolClassPeriods } from '../../../hooks/useScheduleResources'
import { useSchoolCalendarRange } from '../../../hooks/useDayStatus'
import { useYearExams } from '../../../hooks/useExams'
import { useExamCoursesFor } from '../../../hooks/useExamCourses'
import { useCurrentAcademicYear, useGradingPeriods } from '../../../hooks/useSchool'
import { useStaffNames } from '../../../hooks/useStaff'
import { pickTerm, periodId } from '../../../lib/progress'
import {
  classDay,
  comingUp,
  dayRegisters,
  isFamily,
  rangeChunks,
  streamDays,
  type BellPeriod,
  type ClassSubject,
  type ComingUp,
  type DayRegister,
  type RangeDay,
  type StreamEvent,
  type StreamPersona,
} from '../../../lib/classroom-stream'

const STREAM_WINDOW_DAYS = 14
const RANGE_MAX_DAYS = 62

export interface StreamHomework {
  itemId: string
  type: 'assignment' | 'quiz' | 'material' | 'question'
  title: string
  description?: string
  dueDate?: string
  author: string
  attachments: { attachmentId: string; fileName: string; fileSize?: number; fileUrl?: string }[]
}

export interface StreamRoutine {
  exam: ExamResponseDto
  papers: { date: string; subject: string }[]
}

export type ClassStreamEvent = StreamEvent<StreamHomework, DayRegister, StreamRoutine>

const sectionAttendanceRangeKey = (sectionId: string, schoolId: string, from: string, to: string) => ['section-attendance', 'range', sectionId, schoolId, from, to] as const

function clockMinutes(timeZone: string | undefined, now: Date): number {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now)
    const part = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0)
    return part('hour') * 60 + part('minute')
  } catch {
    return now.getHours() * 60 + now.getMinutes()
  }
}

function useSchoolClock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(id)
  }, [])
  return now
}

function useRangeReads(sectionId: string, schoolId: string, spans: readonly { from: string; to: string }[], enabled: boolean) {
  return useQueries({
    queries: spans.map((s) => ({
      queryKey: sectionAttendanceRangeKey(sectionId, schoolId, s.from, s.to),
      queryFn: ({ signal }: { signal: AbortSignal }) => getSectionAttendanceRange(sectionId, schoolId, s.from, s.to, signal),
      enabled: enabled && !!sectionId && !!schoolId,
      staleTime: 60 * 1000,
      retry: (n: number, err: unknown) => readApiError(err).status !== 403 && n < 1,
    })),
    combine: (results) => ({
      days: results.flatMap((r) => (r.data?.dates ?? []) as unknown as RangeDay[]),
      loading: results.some((r) => r.isLoading),
      denied: results.some((r) => r.isError && readApiError(r.error).status === 403),
      error: results.some((r) => r.isError && readApiError(r.error).status !== 403),
      fetchedAt: results.reduce((m, r) => Math.max(m, r.dataUpdatedAt), 0),
      retry: () => results.forEach((r) => r.isError && void r.refetch()),
    }),
  })
}

/**
 * One pupil's register in this classroom, read through the student-scoped
 * endpoint and kept to that pupil and this classroom whatever comes back.
 */
function useOwnRangeReads(studentId: string | undefined, sectionId: string, schoolId: string, spans: readonly { from: string; to: string }[], enabled: boolean) {
  return useQueries({
    queries: spans.map((s) => ({
      queryKey: ['section-attendance', 'student', studentId ?? '', sectionId, schoolId, s.from, s.to] as const,
      queryFn: ({ signal }: { signal: AbortSignal }) => getStudentSectionAttendance(studentId!, sectionId, schoolId, s.from, s.to, signal),
      enabled: enabled && !!studentId && !!sectionId && !!schoolId,
      staleTime: 60 * 1000,
      retry: (n: number, err: unknown) => readApiError(err).status !== 403 && n < 1,
    })),
    combine: (results) => {
      const byDate = new Map<string, RangeDay['items'][number][]>()
      for (const r of results) {
        for (const rec of r.data ?? []) {
          if (rec.studentId !== studentId || rec.sectionId !== sectionId) continue
          const date = rec.date.slice(0, 10)
          byDate.set(date, [...(byDate.get(date) ?? []), rec])
        }
      }
      return {
        days: [...byDate].sort(([a], [b]) => a.localeCompare(b)).map(([date, items]): RangeDay => ({ date, items })),
        loading: results.some((r) => r.isLoading),
        denied: results.some((r) => r.isError && readApiError(r.error).status === 403),
        error: results.some((r) => r.isError && readApiError(r.error).status !== 403),
        fetchedAt: results.reduce((m, r) => Math.max(m, r.dataUpdatedAt), 0),
        retry: () => results.forEach((r) => r.isError && void r.refetch()),
      }
    },
  })
}

/** The class's subjects: the register section and each subject section of the same grade and letter, with when they meet. */
function classSubjects(section: SectionResponseDto, all: readonly SectionResponseDto[]): ClassSubject[] {
  const grade = section.gradeLevel
  const letter = section.sectionNumber
  const mates = grade ? all.filter((s) => s.gradeLevel === grade && s.sectionNumber === letter && (s.meetings?.length ?? 0) > 0) : []
  const list = mates.length ? mates : (section.meetings?.length ?? 0) > 0 ? [section] : []
  return list.map((s) => ({ sectionId: s.sectionId, subject: s.courseName?.trim() || s.sectionName || '', teacher: s.primaryTeacherName?.trim() || null, meetings: s.meetings ?? [] }))
}

export function useClassroomStream(section: SectionResponseDto, schoolId: string, persona: StreamPersona, opts: { chunks: number; progress: boolean; childId?: string }) {
  const settings = useSchoolSettings()
  const timeZone = settings?.timezone ?? undefined
  const now = useSchoolClock()
  const today = schoolDayOf(now, timeZone) ?? ''
  const nowMin = clockMinutes(timeZone, now)
  const family = isFamily(persona)
  const sectionId = section.sectionId

  const year = useCurrentAcademicYear(schoolId, !section.academicYearId)
  const yearId = section.academicYearId || year.data?.yearId || ''

  const roster = useSectionRoster({ sectionId, schoolId, enabled: !family })
  const names = useMemo(() => new Map((roster.data?.students ?? []).map((s) => [s.studentId, s.studentName?.trim() || ''])), [roster.data])

  const windowSpans = useMemo(
    () => Array.from({ length: opts.chunks }, (_, k) => ({ from: addIsoDays(today, -STREAM_WINDOW_DAYS * (k + 1) + 1), to: addIsoDays(today, -STREAM_WINDOW_DAYS * k) })),
    [today, opts.chunks],
  )
  // A family reads only its own pupil's records, never the class's (and nothing without the pupil's id).
  const childId = family ? opts.childId || undefined : undefined
  const classRead = useRangeReads(sectionId, schoolId, windowSpans, !!today && !family)
  const ownRead = useOwnRangeReads(childId, sectionId, schoolId, windowSpans, !!today && family)
  const recent = family ? ownRead : classRead
  const registers = useMemo(() => (family ? [] : dayRegisters(recent.days, names)), [family, recent.days, names])
  const todayRegister = registers.find((r) => r.date === today) ?? null
  const ownToday = childId ? (recent.days.find((d) => d.date.slice(0, 10) === today)?.items ?? []).find((r) => r.studentId === childId) ?? null : null
  const childRecord = childId ? recent.days.flatMap((d) => d.items).find((r) => r.studentId === childId) : undefined
  const childName = childRecord?.studentName?.trim() || null

  const periodsQuery = useGradingPeriods(schoolId, yearId, opts.progress && !family && !!yearId)
  const term = useMemo(() => {
    const list = periodsQuery.data ?? []
    const id = pickTerm(list, today)
    return list.find((p) => periodId(p) === id) ?? null
  }, [periodsQuery.data, today])
  const termSpans = useMemo(() => {
    if (!term || !today) return []
    const start = term.startDate.slice(0, 10)
    const end = term.endDate.slice(0, 10) < today ? term.endDate.slice(0, 10) : today
    return start <= end ? rangeChunks(start, end, RANGE_MAX_DAYS) : []
  }, [term, today])
  const termRead = useRangeReads(sectionId, schoolId, termSpans, opts.progress && !family)

  const classwork = useClassworkItems(sectionId, schoolId)
  const authorIds = useMemo(() => (classwork.data?.items ?? []).map((i) => i.createdBy as string | undefined), [classwork.data])
  const authorName = useStaffNames(schoolId, '', !family, authorIds)

  // A family reads its pupil's own classrooms, not the school's sections.
  const allSections = useAllSchoolSections(schoolId, family ? undefined : yearId || undefined)
  const ownSections = useStudentSections({ studentId: childId ?? '', schoolId, academicYearId: yearId, enabled: family && !!childId })
  const subjects = useMemo<ClassSubject[]>(
    () =>
      family
        ? (ownSections.data ?? [])
            .filter((s) => s.studentId === childId && (s.meetings?.length ?? 0) > 0)
            .map((s) => ({ sectionId: s.sectionId, subject: s.courseName?.trim() || s.sectionName || '', teacher: s.teacherName?.trim() || null, meetings: s.meetings ?? [] }))
        : classSubjects(section, allSections.sections),
    [family, ownSections.data, childId, section, allSections.sections],
  )
  const subjectCourses = useMemo(
    () => (family ? (ownSections.data ?? []).filter((s) => s.studentId === childId).map((s) => s.courseId) : allSections.sections.filter((s) => subjects.some((c) => c.sectionId === s.sectionId)).map((s) => s.courseId)),
    [family, ownSections.data, childId, allSections.sections, subjects],
  )
  const periodsRead = useSchoolClassPeriods(schoolId)
  const bell = useMemo<BellPeriod[]>(
    () =>
      (periodsRead.data?.items ?? []).map((p) => ({ periodId: p.periodId, name: p.classPeriodName, start: p.startTime, end: p.endTime, academic: p.isAcademic !== false, sortOrder: p.sortOrder })),
    [periodsRead.data],
  )
  const weekday = today ? new Date(`${today}T00:00:00Z`).getUTCDay() : 0
  const day = useMemo(() => classDay(bell, subjects, weekday, nowMin), [bell, subjects, weekday, nowMin])

  const ahead = useSchoolCalendarRange(schoolId, addIsoDays(today, 1), addIsoDays(today, 31), !!today)
  const exams = useYearExams(schoolId, yearId, !!yearId)
  const grade = section.gradeLevel
  const nextExam = useMemo(
    () =>
      (exams.data?.items ?? [])
        .filter((e) => e.status !== 'draft' && e.endDate.slice(0, 10) >= today && (!grade || !e.gradeLevels?.length || e.gradeLevels.includes(grade)))
        .sort((a, b) => a.startDate.localeCompare(b.startDate))[0] ?? null,
    [exams.data, today, grade],
  )
  const papersRead = useExamCoursesFor(nextExam ? [nextExam.examId] : [], schoolId, !!nextExam)
  const routine = useMemo<StreamRoutine | null>(() => {
    if (!nextExam) return null
    const courseIds = new Set([section.courseId, ...subjectCourses])
    const papers = ((papersRead.byExam.get(nextExam.examId) ?? []) as ExamCourseResponseDto[])
      .filter((p) => p.sittingDate && courseIds.has(p.courseId))
      .map((p) => ({ date: p.sittingDate!.slice(0, 10), subject: p.courseName?.trim() || p.courseCode || '' }))
      .sort((a, b) => a.date.localeCompare(b.date))
    return { exam: nextExam, papers }
  }, [nextExam, papersRead.byExam, section.courseId, subjectCourses])

  const homework = useMemo<(StreamHomework & { at: string })[]>(
    () =>
      (classwork.data?.items ?? [])
        .filter((i) => i.status === 'published')
        .map((i) => ({
          itemId: i.itemId,
          type: i.type,
          title: i.title,
          description: i.description ?? undefined,
          dueDate: i.dueDate?.slice(0, 10),
          author: family ? '' : authorName(i.createdBy as string | undefined),
          attachments: (i.attachments ?? []).map((a) => ({ attachmentId: a.attachmentId, fileName: a.fileName, fileSize: a.fileSize, fileUrl: a.fileUrl })),
          at: i.publishedAt ?? i.createdAt,
        })),
    [classwork.data, authorName, family],
  )

  const windowFrom = windowSpans[windowSpans.length - 1]?.from ?? today
  const events = useMemo<ClassStreamEvent[]>(() => {
    const list: ClassStreamEvent[] = []
    for (const h of homework) list.push({ kind: 'homework', at: h.at, key: h.itemId, item: h })
    if (!family) for (const r of registers) list.push({ kind: 'attendance', at: r.at, key: `att-${r.date}`, register: r })
    if (routine && routine.papers.length) list.push({ kind: 'routine', at: routine.exam.updatedAt, key: routine.exam.examId, exam: routine })
    return list
  }, [homework, registers, routine, family])
  const days = useMemo(() => streamDays(events, (at) => schoolDayOf(at, timeZone) ?? '', windowFrom), [events, timeZone, windowFrom])

  const ahead3 = useMemo(() => {
    const rows: ComingUp[] = []
    for (const h of homework) if (h.dueDate && h.type !== 'material') rows.push({ date: h.dueDate, kind: 'due', title: h.title, ref: h.itemId })
    if (nextExam) rows.push({ date: nextExam.startDate.slice(0, 10), kind: 'exam', title: nextExam.examName, ref: nextExam.examId })
    for (const [date, d] of ahead.data ?? []) if (!d.isInstructionalDay && new Date(`${date}T00:00:00Z`).getUTCDay() !== 6) rows.push({ date, kind: 'holiday', title: d.name ?? '', ref: date })
    return comingUp(rows, today)
  }, [homework, nextExam, ahead.data, today])

  const loading = classwork.isLoading || recent.loading || (!family && roster.isLoading)
  const error = classwork.isError && recent.error

  return {
    today,
    nowMin,
    timeZone,
    yearId,
    roster: roster.data?.students ?? [],
    names,
    registers,
    todayRegister,
    ownToday,
    childId,
    childName,
    attendanceDenied: recent.denied,
    subjects,
    bell,
    day,
    comingUp: ahead3,
    days,
    windowFrom,
    homeworkCount: homework.length,
    term,
    termDays: termRead.days,
    termLoading: termRead.loading || periodsQuery.isLoading,
    termDenied: termRead.denied,
    termAsOf: termRead.fetchedAt,
    loading,
    error,
    retry: () => {
      void classwork.refetch()
      recent.retry()
    },
  }
}

export type ClassroomStream = ReturnType<typeof useClassroomStream>
