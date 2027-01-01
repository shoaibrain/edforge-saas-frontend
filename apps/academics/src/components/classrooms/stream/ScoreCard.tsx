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

export function ScoreCard({ card, time, author, course, sectionName, teacherName, passing, share, own, online, onShare }: ScoreCardProps) {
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
        footer={
          <StreamFooter>
            <span className="min-w-0 flex-1">{who()}</span>
            <Button variant="ghost" size="sm" onClick={() => navigate({ search: { tab: 'progress' } as never })}>
              {t('classroom.scores.open')}
              <ChevronRight className="size-4" aria-hidden="true" />
            </Button>
            {share && own && online && (
              // A failed write is asked again in the same direction: share what is unshared, stop what is still shared.
              <Button variant={share.kind === 'shared' ? 'ghost' : 'secondary'} size="sm" onClick={() => onShare(share.kind === 'staff')}>
                {share.failed ? t('classroom.scores.retry') : share.kind === 'shared' ? t('classroom.scores.stop') : t('classroom.scores.share', { name: sectionName })}
              </Button>
            )}
          </StreamFooter>
        }
      >
        <StreamBody>{summary()}</StreamBody>
        <div
          role="img"
          aria-label={[
            t('classroom.scores.plot', { count: scores.length, possible, average }),
            passing === null ? undefined : t('classroom.scores.passing', { score: passing }),
          ].filter(Boolean).join('; ')}
          className="relative mx-1.5 mt-7 h-24"
        >
          {scores.map((value, i) => {
            const height = stack.get(value) ?? 0
            stack.set(value, height + 1)
            return (
              <span
                key={i}
                aria-hidden="true"
                className={`absolute size-2 -translate-x-1/2 rounded-full ${passing !== null && value < passing ? 'bg-[rgb(var(--state-warning-mark))]' : 'bg-[rgb(var(--text-tertiary))] opacity-70'}`}
                style={{ left: place(value), bottom: `${30 + height * 10}px` }}
              />
            )
          })}
          {passing !== null && (
            <span aria-hidden="true" className="absolute -top-1.5 bottom-6 border-l border-dashed border-[rgb(var(--state-warning-mark))]" style={{ left: place(passing) }}>
              <span className="absolute -top-3.5 right-1 text-xs font-semibold whitespace-nowrap text-[rgb(var(--state-warning-fg))]">{t('classroom.scores.passingMark', { score: passing })}</span>
            </span>
          )}
          <span aria-hidden="true" className="absolute -top-1.5 bottom-6 border-l border-[rgb(var(--text-primary))]" style={{ left: place(average) }}>
            <span className="absolute -top-3.5 left-1 text-xs font-semibold whitespace-nowrap text-[rgb(var(--text-secondary))]">{t('classroom.scores.averageMark', { average })}</span>
          </span>
          <span aria-hidden="true" className="absolute inset-x-0 bottom-6 h-px bg-[rgb(var(--border-primary))]" />
          {[0, 1, 2, 3, 4].map((quarter) => (
            <span key={quarter} aria-hidden="true" className="absolute bottom-0 -translate-x-1/2 text-xs tabular-nums text-[rgb(var(--text-tertiary))]" style={{ left: `${quarter * 25}%` }}>
              {(possible * quarter) / 4}
            </span>
          ))}
        </div>
      </StreamCard>
    </StreamEvent>
  )
}
