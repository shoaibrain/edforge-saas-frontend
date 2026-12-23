/** The quick look of what is open: an item of the calendar, or a class's lesson. */
import type { ReactNode } from 'react'
import { appLinkClick } from '@edforge/config/school-context-channel'
import { quickLookOf, type QuickLookFact } from '@edforge/ui'
import type { SchoolLesson } from '../../../components/calendar'
import { placeHref } from '../../../config/nav-v2'
import { clockWords } from './dates'
import type { Look, Scene } from './scene'
import { WORDS } from './words'

/** A step that leads somewhere; with nowhere to lead it is not drawn. */
export function StepLink({ href, plain, children }: { href: string | null | undefined; plain?: boolean; children: ReactNode }) {
  if (!href) return null
  return (
    <a href={href} onClick={appLinkClick(href)} className={plain ? 'ef-btn plain' : 'ef-btn filled'}>
      {children}
    </a>
  )
}

export function itemLook({ items, selected, kinds, bell, dates, onClose }: Pick<Scene, 'items' | 'selected' | 'kinds' | 'bell' | 'dates' | 'onClose'>): Look | undefined {
  if (selected === undefined) return undefined
  const tapped = items.find((item) => item.id === selected)
  const item = (tapped?.opens !== undefined && items.find((each) => each.id === tapped.opens)) || tapped
  if (!item) return undefined
  return {
    look: quickLookOf(item, { kinds, bell, formatDays: dates.full, formatTime: clockWords }),
    kinds,
    onClose,
    ...(item.next && { actions: <StepLink href={item.next.href}>{item.next.label}</StepLink> }),
  }
}

export function lessonLook(id: string, lesson: SchoolLesson, { role, place, today, dates, kinds, onClose }: Scene): Look {
  const { mark, teacher, room, attendance, note, periodName, className, subject, start, end } = lesson
  const missing = mark === 'noTeacher'
  const facts: QuickLookFact[] = [
    ...(role === 'teacher' ? [] : [{ label: WORDS.teacher, value: missing ? WORDS.noTeacher : teacher || WORDS.noTeacher, ...((missing || !teacher) && { tone: 'danger' as const }) }]),
    ...(room ? [{ label: WORDS.room, value: room }] : []),
    ...(attendance === null ? [] : [{ label: WORDS.attendance, value: attendance ? WORDS.marked : WORDS.notMarked }]),
  ]
  const href = role === 'teacher' ? placeHref('take-attendance/roll', role, { sectionId: lesson.class }) : missing ? placeHref('timetable/cover', role) : null
  return {
    look: {
      id,
      kind: 'period',
      title: subject ? `${className} · ${subject}` : className,
      when: place.day === today ? `Today, ${dates.day(today)}` : dates.weekday(place.day),
      time: WORDS.lessonTime(clockWords(start), clockWords(end), periodName),
      facts,
      ...(note && { say: `${note}.` }),
    },
    kinds,
    onClose,
    ...(href && { actions: <StepLink href={href}>{role === 'teacher' ? WORDS.takeAttendance : WORDS.findCover}</StepLink> }),
  }
}
