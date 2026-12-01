/**
 * E5 Term results on a phone (/students/$studentId?tab=results, #717 plan
 * §4 B3): one published result card (the latest, or `?card=`), its GPA or
 * percentage with the change since the card before, each subject's theory
 * and practical marks with the grade and point, and why a subject was not
 * graded. "Print report card" opens the same print window as the desktop
 * drawer; there is no PDF endpoint yet (D2).
 */
import { useMemo } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { toast } from 'sonner'
import type { ResultCardResponseDto, StudentProfileResponseDto } from '@aibrains/shared-types'
import { EmptyState, GroupedList, ListRow, MobilePageFrame, Sparkline, StickySaveBar } from '@edforge/ui'
import { addIsoDays, useSchoolDate } from '@edforge/date-utils'
import { useAcademicsI18n } from '../../../../lib/i18n'
import { useActiveSchoolId } from '../../../../stores/app.store'
import { useExam } from '../../../../hooks/useExams'
import { useSchoolProfile } from '../../../../hooks/useSchool'
import { isNgScore, ngReason } from '../../../../lib/exams/cards'
import { gradeName } from '../../../school/curriculum/labels'
import { useStudentTrends } from '../../../school/gradebook/useStudentRates'
import { LOW_ATTENDANCE_WINDOW_DAYS } from '../../../../lib/school/students'
import { openReportCardPrint, reportCardPrintOptions } from '../../../exams/ReportCardPrint'
import { usePush } from '../../../school/students/phone/push'
import { headline, usePublishedCards } from './results'

const DANGER = 'text-[rgb(var(--state-danger-fg))]'
const UP = 'text-[rgb(var(--state-success-fg))]'

export function PhoneResults({ student, cardId, fromFamily }: { student: StudentProfileResponseDto; cardId?: string; fromFamily?: string }) {
  const { t, formatNumber, formatDate, locale } = useAcademicsI18n()
  const push = usePush()
  const navigate = useNavigate()
  const schoolId = useActiveSchoolId() || ''
  const { format, today } = useSchoolDate()
  const ids = useMemo(() => [student.studentId], [student.studentId])
  const trend = useStudentTrends(schoolId, ids, addIsoDays(today, -LOW_ATTENDANCE_WINDOW_DAYS), today).trends.get(student.studentId)
  const attendanceRate = trend && trend.totalDays > 0 ? Math.min(100, trend.rate) : null
  const results = usePublishedCards(student.currentEnrollment?.enrollmentId)
  const index = cardId ? results.cards.findIndex((c) => c.cardId === cardId) : results.cards.length - 1
  const card = index >= 0 ? results.cards[index] : undefined
  const before = index > 0 ? results.cards[index - 1] : undefined
  const exam = useExam(card?.examId ?? '', schoolId, !!card)
  const prevExam = useExam(before?.examId ?? '', schoolId, !!before)
  const school = useSchoolProfile(schoolId, !!card)
  const k = (key: string, o?: Record<string, unknown>) => t(`studentsModule.phone.results.${key}`, o)

  const now = card ? headline(card) : null
  const was = before ? headline(before) : null
  const series = useMemo(() => (now ? results.cards.map(headline).filter((h) => h.kind === now.kind).map((h) => h.value) : []), [results.cards, now])
  const change = now && was && was.kind === now.kind ? Math.round((now.value - was.value) * 100) / 100 : null

  const back = {
    label: student.fullName,
    ...push({ to: '/students/$studentId', params: { studentId: student.studentId }, search: fromFamily ? { family: fromFamily } : {} }),
  }
  const state = results.isLoading ? 'loading' : 'ready'
  const print = () => {
    if (!card || !exam.data) return
    const ok = openReportCardPrint(card, exam.data, school.data?.name, reportCardPrintOptions(t, exam.data, { printedOn: formatDate(new Date()), lang: locale }))
    if (!ok) toast.error(k('popupBlocked'))
  }

  return (
    <MobilePageFrame
      title={exam.data?.examName ?? k('title')}
      subtitle={card ? [gradeName(student.currentGradeLevel, t), card.publishedAt ? k('published', { date: format(card.publishedAt, 'monthDay') }) : ''].filter(Boolean).join(' · ') : undefined}
      chrome="pushed"
      hideTabBar
      back={back}
      state={state}
      bottomBar={card ? <StickySaveBar primary={{ label: k('print'), onPress: print, disabled: !exam.data }} /> : undefined}
    >
      {!card || !now ? (
        <EmptyState size="card" title={k('none')} description={k('noneBody')} />
      ) : (
        <>
          <section aria-label={k('summary')} className="flex items-center gap-5 rounded-2xl bg-[rgb(var(--background-secondary))] px-5 py-4">
            <span className="flex flex-col">
              <b className="text-5xl font-bold tabular-nums text-[rgb(var(--text-primary))]">{now.kind === 'gpa' ? formatNumber(now.value) : `${formatNumber(now.value)}%`}</b>
              <span className="text-base text-[rgb(var(--text-secondary))]">{[now.kind === 'gpa' ? 'GPA' : k('percentage'), card.overallGrade || card.division || ''].filter(Boolean).join(' · ')}</span>
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-1.5">
              {change !== null && change !== 0 && (
                <span className="text-base text-[rgb(var(--text-primary))]">
                  <b className={change > 0 ? UP : DANGER}>{change > 0 ? '▲' : '▼'} {formatNumber(Math.abs(change))}</b>{' '}
                  {prevExam.data ? k('since', { exam: prevExam.data.examName }) : k('sinceLast')}
                </span>
              )}
              {series.length >= 2 && (
                <>
                  <Sparkline values={series} tone="academics" width={160} height={32} label={k('trend', { count: series.length, value: formatNumber(series.length) })} />
                  <span className="text-sm text-[rgb(var(--text-secondary))]">{k('lastExams', { count: series.length, value: formatNumber(series.length) })}</span>
                </>
              )}
            </span>
          </section>

          <GroupedList
            header={k('subjects', { value: formatNumber(card.courseScores.length) })}
            footer={[k('policy'), attendanceRate !== null ? k('attendance', { rate: formatNumber(Math.round(attendanceRate)) }) : ''].filter(Boolean).join(' ')}
          >
            {card.courseScores.map((c) => (
              <ListRow key={c.courseId} title={c.courseName ?? c.courseId} subtitle={subjectLine(c, k, formatNumber)} value={<b className={isNgScore(c) ? DANGER : 'text-[rgb(var(--text-primary))]'}>{isNgScore(c) ? 'NG' : `${c.grade} · ${formatNumber(c.gpa)}`}</b>} />
            ))}
          </GroupedList>

          {results.cards.length > 1 && (
            <GroupedList header={k('others')}>
              {[...results.cards].reverse().filter((c) => c.cardId !== card.cardId).map((c) => (
                <OtherCard key={c.cardId} card={c} onOpen={() => void navigate({ to: '/students/$studentId', params: { studentId: student.studentId }, search: { tab: 'results', card: c.cardId, ...(fromFamily ? { family: fromFamily } : {}) } as never, replace: true })} />
              ))}
            </GroupedList>
          )}
        </>
      )}
    </MobilePageFrame>
  )
}

function OtherCard({ card, onOpen }: { card: ResultCardResponseDto; onOpen: () => void }) {
  const { formatNumber } = useAcademicsI18n()
  const schoolId = useActiveSchoolId() || ''
  const exam = useExam(card.examId, schoolId)
  const h = headline(card)
  return <ListRow title={exam.data?.examName ?? '…'} value={h.kind === 'gpa' ? `GPA ${formatNumber(h.value)}` : `${formatNumber(h.value)}%`} onPress={onOpen} subtitle={card.overallGrade || card.division || undefined} />
}

type Score = ResultCardResponseDto['courseScores'][number]

function subjectLine(c: Score, k: (key: string, o?: Record<string, unknown>) => string, n: (v: number) => string) {
  if (isNgScore(c)) {
    const r = ngReason(c)
    return <span className="text-[rgb(var(--state-danger-fg))]">{r.key === 'absent' ? k('ngAbsent') : r.key === 'part' ? k('ngPart', { part: r.part, obtained: n(r.obtained), pass: n(r.pass) }) : k('ngBelow')}</span>
  }
  const parts = c.components ?? []
  if (parts.length) return parts.map((p) => k('part', { part: p.label ?? p.code, obtained: n(p.obtained), full: n(p.fullMarks) })).join(' · ')
  return k('marks', { obtained: n(c.rawScore), full: n(c.maxMarks) })
}
