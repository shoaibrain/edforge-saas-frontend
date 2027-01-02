/**
 * "Coming up" above the stream, from the reads the calendar, exams, meetings
 * and the stream already hold. A read that failed hides the list: a list with
 * a holiday quietly missing would be read as there being none.
 */

import { useNavigate } from '@tanstack/react-router'
import { useExamList, useExamPapers, useMeetingDays, useMeetingTimes, useRangeEvents } from '@edforge/api-client/hooks'
import { addIsoDays, formatSchoolDate, periodClockLabel, weekdayName } from '@edforge/date-utils'
import { navigateApp } from '@edforge/config/school-context-channel'
import { useTranslation } from '@edforge/i18n'
import { ComingUp } from '@edforge/ui'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { AHEAD_DAYS, classComingUp, ownRooms, type Dated } from './comingUpItems'
import { dayWords } from './dayWords'
import { useClassFeed } from './useClassFeed'
import { useClassGroup } from './useClassGroup'

const dow = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay()
const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)

export function ClassComingUp({ section, schoolId }: { section: SectionResponseDto; schoolId: string }) {
  const { t, i18n } = useTranslation('portal')
  const navigate = useNavigate()
  const group = useClassGroup(section)
  const today = group.classes.today
  const to = addIsoDays(today, AHEAD_DAYS)
  // The stream's own read, shared.
  const posts = useClassFeed(schoolId, section.sectionId, group.ids, { enabled: !group.classes.loading })
  const exams = useExamList(schoolId, { limit: 50 })
  const events = useRangeEvents(schoolId, today, to)
  const meetings = useMeetingDays(schoolId, today)

  const reads = [posts, exams, events, meetings]
  const settled = !group.classes.loading && !posts.partial && reads.every((r) => r.state !== 'loading' && r.state !== 'failed')
  const { shown, later } = classComingUp(
    {
      homework: posts.state === 'ready' ? posts.posts.flatMap((p) => (p.kind === 'classwork' && p.classwork?.type !== 'material' ? [{ postId: p.postId, title: p.title ?? '', due: p.classwork?.dueDate }] : [])) : [],
      exams: exams.state === 'ready' ? exams.rows : [],
      events: events.state === 'ready' ? events.data?.items ?? [] : [],
      meetings: meetings.state === 'ready' ? meetings.data?.items ?? [] : [],
    },
    { today, to, grade: group.grade, sectionIds: group.ids },
  )

  const meeting = shown.find((d) => d.kind === 'meeting')
  const times = useMeetingTimes(schoolId, meeting?.id ?? '', { canRead: !!meeting })
  const exam = shown.find((d) => d.kind === 'exam')
  const papers = useExamPapers(schoolId, exam?.id ?? '', { canRead: !!exam })

  if (!settled || shown.length === 0) return null

  // "1:00 to 4:00 PM": one "PM" for both when they share it.
  const hoursWords = (from: string, until: string) => {
    const half = /\s?[AP]M$/.exec(until)?.[0]
    return t('classroom.coming.hours', { from: half && from.endsWith(half) ? from.slice(0, -half.length) : from, to: until })
  }
  // The class's own first paper: "English first, 1:00 PM".
  const firstPaper = () => {
    const mine = new Set(group.rows.map((r) => r.courseId))
    const paper = (papers.state === 'ready' ? papers.data?.items ?? [] : [])
      .filter((p) => mine.has(p.courseId) && p.sittingDate && p.startTime)
      .sort((a, b) => `${a.sittingDate} ${a.startTime} ${a.courseName}`.localeCompare(`${b.sittingDate} ${b.startTime} ${b.courseName}`))[0]
    return paper && t('classroom.coming.firstPaper', { subject: paper.courseName, time: periodClockLabel(paper.startTime!, i18n.language) })
  }
  const meetingDetail = () => {
    const slots = times.state === 'ready' ? times.data?.items ?? [] : []
    if (slots.length === 0) return ''
    const from = slots.map((s) => s.startTime).sort()[0]
    const until = slots.map((s) => s.endTime).sort().at(-1)!
    const hours = hoursWords(periodClockLabel(from, i18n.language), periodClockLabel(until, i18n.language))
    return ownRooms(slots) ? t('classroom.coming.ownRooms', { hours }) : hours
  }
  const detail = (d: Dated) => {
    if (d.kind === 'homework') {
      const post = posts.posts.find((p) => p.postId === d.id)
      const row = group.rows.find((r) => r.id === post?.sectionId)
      return [row?.subject || section.courseName, row?.teacher || section.primaryTeacherName].filter(Boolean).join(' · ')
    }
    if (d.kind === 'exam') {
      const count = daysBetween(today, d.date)
      const paper = d.id === exam?.id ? firstPaper() : undefined
      // After the paper it reads on in one line: "… · in 2 days".
      return paper ? `${paper} · ${t('classroom.coming.inDaysAfter', { count })}` : t('classroom.coming.inDays', { count })
    }
    if (d.kind === 'meeting') return meetingDetail()
    return t('classroom.coming.fromCalendar')
  }
  const title = (d: Dated) => {
    if (d.kind === 'homework') return t('classroom.coming.due', { title: d.title })
    // "Winter term exams begin", "Midterm exam begins".
    if (d.kind === 'exam') return t(/s$/i.test(d.title) ? 'classroom.coming.begin' : 'classroom.coming.begins', { exam: d.title })
    if (d.kind === 'noSchool') return d.title ? t('classroom.coming.noSchoolFor', { name: d.title }) : t('classroom.coming.noSchool')
    return d.title
  }
  const openers: Partial<Record<Dated['kind'], (id: string) => void>> = {
    homework: () => void navigate({ search: { tab: 'classwork' } as never }),
    exam: (id) => void navigate({ to: '/exams/$examId', params: { examId: id } as never }),
  }
  // The month as the school's own calendar names it ("February", "Magh").
  const month = (day: string) => formatSchoolDate(day, 'long').match(/[\p{L}\p{M}]+/u)?.[0] ?? ''
  const oneMonth = shown.every((d) => month(d.date) === month(shown[0].date))

  return (
    <ComingUp
      title={oneMonth ? t('classroom.coming.titleIn', { month: month(shown[0].date) }) : t('classroom.coming.title')}
      items={shown.map((d) => {
        const open = d.open ? openers[d.kind] : undefined
        // Every dated row leads somewhere: its own page, else that day on the calendar.
        const onSelect = open ? () => open(d.open!) : () => navigateApp(`/calendar?view=day&date=${d.date}`)
        return {
          id: d.id,
          day: Number(d.date.slice(8, 10)),
          weekday: weekdayName(dow(d.date), i18n.language, 'short'),
          kind: d.kind,
          title: title(d),
          detail: detail(d),
          onSelect,
        }
      })}
      footnote={later.length ? t('classroom.coming.alsoNoSchoolBare', { date: new Intl.ListFormat(i18n.language === 'ne' ? 'ne' : 'en-GB').format(later.map((d) => dayWords(d.date, i18n.language))) }) : undefined}
    />
  )
}
