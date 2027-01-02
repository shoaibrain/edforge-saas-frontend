/**
 * One assessment's scores on the classroom stream, as staff read them: the
 * average, who has no score yet, every score as a dot, and who can see them.
 * Only the class's own teacher shares or stops.
 */

import { useNavigate } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { formatSchoolDate, schoolDayOf } from '@edforge/date-utils'
import { Button, StreamBody, StreamCard, StreamEvent, StreamFooter } from '@edforge/ui'
import type { ScoreCardData } from './scores'
import type { ShareState } from './useScoreSharing'

export interface ScoreCardProps {
  /** The classroom whose marks the card is from. */
  sectionId: string
  card: ScoreCardData
  time: string
  author: string
  course: string
  sectionName: string
  teacherName?: string
  /** Points needed to pass; null when the class is not judged pass or fail. */
  passing: number | null
  /** Absent while sharing is off: the card then says nothing about who sees it. */
  share?: ShareState
  own: boolean
  online: boolean
  onShare: (to: boolean) => void
}

export function ScoreCard({ sectionId, card, time, author, course, sectionName, teacherName, passing, share, own, online, onShare }: ScoreCardProps) {
  const { t } = useTranslation('portal')
  const navigate = useNavigate()
  const { average, possible, scores, total, missing, previous } = card
  const below = passing === null ? 0 : scores.filter((v) => v < passing).length

  const summary = () => {
    if (missing.length) {
      const tail = share?.kind === 'shared' ? 'missingShared' : share && own ? 'missingOwn' : 'missingOther'
      return [
        t('classroom.scores.scored', { scored: scores.length, total, average, possible }),
        missing.length <= 2
          ? t('classroom.scores.missingNamed', { count: missing.length, names: missing.join(t('classroom.scores.and')) })
          : t('classroom.scores.missingMany', { count: missing.length }),
        share ? t(`classroom.scores.${tail}`) : undefined,
      ].filter(Boolean).join(' ')
    }
    const trend = previous && previous.average !== average ? (average < previous.average ? 'down' : 'up') : undefined
    return [
      trend
        ? t(`classroom.scores.${trend}`, { average, possible, previous: previous!.average, name: previous!.name })
        : t('classroom.scores.average', { average, possible }),
      below ? t('classroom.scores.below', { count: below }) : undefined,
    ].filter(Boolean).join(' ')
  }

  const who = () => {
    if (!share) return null
    if (share.failed) {
      return <span role="alert" className="text-[rgb(var(--state-danger-fg))]">{t(share.kind === 'shared' ? 'classroom.scores.stillShared' : 'classroom.scores.notShared')}</span>
    }
    if (share.kind === 'shared') {
      const day = share.sharedAt ? schoolDayOf(share.sharedAt) : undefined
      return day ? t('classroom.scores.sharedOn', { date: formatSchoolDate(day, 'monthDay') }) : t('classroom.scores.sharedNow')
    }
    if (own) return t('classroom.scores.onlyStaff')
    return teacherName ? t('classroom.scores.onlyStaffUntil', { name: teacherName }) : t('classroom.scores.onlyStaffUntilTeacher')
  }

  const place = (value: number) => `${Math.min(100, Math.max(0, (value / possible) * 100))}%`
  const stack = new Map<number, number>()

  return (
    <StreamEvent timeLabel={time}>
      <StreamCard
        author={{ name: author, role: course ? t('classroom.scores.role', { course, name: card.name }) : t('classroom.scores.roleAlone', { name: card.name }) }}
        tag={{ kind: 'scores', label: t('classroom.tag.scores') }}
        timeLabel={time}
        // The drawing's scores foot sits tighter than a card's (.st-mf).
        footer={
          <StreamFooter className="-mb-1.5 pt-2">
            <span>{who()}</span>
            <span className="flex-1" />
            <a
              href={`/academics/classrooms/${sectionId}?tab=progress&mode=marks&assessment=${encodeURIComponent(card.assignmentId)}`}
              onClick={(e) => {
                e.preventDefault()
                void navigate({ to: '/classrooms/$sectionId', params: { sectionId }, search: { tab: 'progress', mode: 'marks', assessment: card.assignmentId } as never })
              }}
              className="inline-flex min-h-11 items-center gap-2 rounded-[12px] px-4 text-sm leading-4.5 font-semibold whitespace-nowrap text-[rgb(var(--tint))] no-underline"
            >
              {t('classroom.scores.open')}
              <ChevronRight className="size-4.5" aria-hidden="true" />
            </a>
            {share && own && online && (
              // A failed write is asked again in the same direction: share what is unshared, stop what is still shared.
              <Button variant={share.kind === 'shared' ? 'plain' : 'secondary'} size="sm" className="min-h-11 rounded-[12px] px-4 text-sm leading-4.5 font-semibold" onClick={() => onShare(share.kind === 'staff')}>
                {share.failed ? t('classroom.scores.retry') : share.kind === 'shared' ? t('classroom.scores.stop') : t('classroom.scores.share', { name: sectionName })}
              </Button>
            )}
          </StreamFooter>
        }
      >
        <StreamBody>{summary()}</StreamBody>
        <div
          data-marks
          role="img"
          aria-label={[
            t('classroom.scores.plot', { count: scores.length, possible, average }),
            passing === null ? undefined : t('classroom.scores.passing', { score: passing }),
          ].filter(Boolean).join('; ')}
          className="relative mx-1.5 mt-4.5 mb-8.5 h-16.5"
        >
          {scores.map((value, i) => {
            const height = stack.get(value) ?? 0
            stack.set(value, height + 1)
            return (
              <i
                key={i}
                aria-hidden="true"
                className={`absolute -ms-1 size-2 rounded-full ${passing !== null && value < passing ? 'bg-[rgb(var(--state-warning-mark))]' : 'bg-[rgb(var(--text-tertiary))] opacity-70'}`}
                // allow-presentation-style: a dot sits at its score and its place in the stack
                style={{ left: place(value), bottom: height * 10 }}
              />
            )
          })}
          {passing !== null && (
            <span aria-hidden="true" className="absolute -top-1.5 bottom-0 w-0 border-l-[1.5px] border-dashed border-[rgb(var(--state-warning-mark))]" style={{ left: place(passing) }}>
              <em className="absolute -top-3.5 right-1 text-2xs leading-3.5 font-semibold whitespace-nowrap text-[rgb(var(--state-warning-fg))] not-italic">{t('classroom.scores.passingMark', { score: passing })}</em>
            </span>
          )}
          <span aria-hidden="true" className="absolute -top-1.5 bottom-0 w-0 border-l-[1.5px] border-[rgb(var(--text-primary))]" style={{ left: place(average) }}>
            <em className="absolute -top-3.5 left-1 text-2xs leading-3.5 font-semibold whitespace-nowrap text-[rgb(var(--text-secondary))] not-italic">{t('classroom.scores.averageMark', { average })}</em>
          </span>
          <span aria-hidden="true" className="absolute inset-x-0 -bottom-5.5 h-4 border-t-[0.5px] border-[rgb(var(--separator))]">
            {[0, 1, 2, 3, 4].map((quarter) => (
              <span key={quarter} className="absolute top-1 -translate-x-1/2 text-2xs tabular-nums text-[rgb(var(--text-tertiary))]" style={{ left: `${quarter * 25}%` }}>
                {(possible * quarter) / 4}
              </span>
            ))}
          </span>
        </div>
      </StreamCard>
    </StreamEvent>
  )
}
