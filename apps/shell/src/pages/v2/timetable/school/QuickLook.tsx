/** A lesson's quick look, beside its cell: who, when, what is wrong, and what a leader can do. */
import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import { Button, buttonVariants, IconButton } from '@edforge/ui'
import { Link } from '@tanstack/react-router'
import { clock } from '../../today/model/words'
import type { Clash, Lesson, Period } from './model'

/** "Science to 9 and Art to 8 B and 8 C" */
const down = (clash: Clash) => clash.places.map((p) => `${p.subject} to ${p.classes.join(' and ')}`).join(' and ')

const WHY: Record<NonNullable<Lesson['exception']>['kind'], (lesson: Lesson, clash?: Clash) => string> = {
  no: () => 'No teacher is assigned to this lesson.',
  two: (_, clash) => (clash ? `${clash.name ?? 'This teacher'} has ${down(clash)} at the same time. One of them needs another teacher or another period.` : ''),
  room: (lesson) => `This lesson is in ${lesson.room}, not in the class’s own room.`,
  exam: () => 'This lesson gives way to an exam paper.',
}

export function QuickLook({
  cls,
  lesson,
  period,
  weekday,
  clash,
  leader,
  onClose,
  onWeek,
}: {
  cls: string
  lesson: Lesson
  period: Period
  weekday: string
  /** Its teacher's other lessons at this time. */
  clash?: Clash
  leader: boolean
  onClose: () => void
  onWeek?: () => void
}) {
  const close = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    close.current?.focus({ preventScroll: true })
    return () => before?.focus({ preventScroll: true })
  }, [cls, period.id])
  const who = [
    lesson.teachers
      .map((t) => t.name)
      .filter(Boolean)
      .join(', '),
    lesson.room,
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <div
      data-quicklook
      role="dialog"
      aria-label={`${cls}, Period ${period.number}`}
      onKeyDown={(e) => e.key === 'Escape' && onClose()}
      /* allow-arbitrary-spacing: the design's quick look has 14px corners (.tt-pop) */
      className="ef-elevated absolute z-20 flex w-80 flex-col gap-2 rounded-[14px] bg-background-elevated p-4 shadow-popover"
    >
      <div className="flex items-center gap-2">
        <b className="text-phone-body font-semibold leading-5.5">
          {lesson.subject} · {cls}
        </b>
        <IconButton
          ref={close}
          size="icon"
          variant="secondary"
          className="rounded-full text-text-secondary [&_svg]:stroke-[2.25]"
          iconSize={16}
          icon={X}
          label="Close"
          onClick={onClose}
        />
      </div>
      <span className="text-phone-footnote text-text-secondary">{`${weekday}s, Period ${period.number}${period.start ? `, ${clock(period.start)}` : ''}`}</span>
      {lesson.teachers.length > 0 && who && <p className="m-0 text-phone-footnote">{who}</p>}
      {lesson.exception && <p className="m-0 text-phone-footnote text-text-secondary">{WHY[lesson.exception.kind](lesson, clash)}</p>}
      <div className="mt-1 flex flex-wrap items-center gap-2">
        {leader && lesson.exception?.kind === 'no' && (
          <Link to={`/academics/classrooms/${lesson.sectionId}/edit` as string} className={buttonVariants()}>
            Choose a teacher
          </Link>
        )}
        {leader && lesson.exception?.kind === 'two' && (
          <Link to="/academics/setup/timetable" className={buttonVariants({ variant: 'gray' })}>
            Move {clash?.places.flatMap((p) => p.classes).find((c) => c !== cls) ?? cls} to another period
          </Link>
        )}
        {onWeek && (
          <Button variant="plain" onClick={onWeek}>
            {`Open ${cls}'s week`}
          </Button>
        )}
      </div>
    </div>
  )
}
