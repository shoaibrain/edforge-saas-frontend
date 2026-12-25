/**
 * One assessment's scores on the classroom stream, as staff read them: the
 * average, who has no score yet, every score as a dot, and who can see them.
 * Only the class's own teacher shares or stops.
 */

import { useNavigate } from '@tanstack/react-router'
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
        author={{ name: author, role: t('classroom.scores.role', { course, name: card.name }) }}
        timeLabel={time}
        footer={
          <StreamFooter>
            <span className="min-w-0 flex-1">{who()}</span>
            <Button variant="ghost" size="sm" onClick={() => navigate({ search: { tab: 'progress' } as never })}>
              {t('classroom.scores.open')}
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
          className="relative mx-1.5 mt-3 h-20"
        >
          {scores.map((value, i) => {
            const height = stack.get(value) ?? 0
            stack.set(value, height + 1)
            return (
              <span
                key={i}
                aria-hidden="true"
                className={`absolute size-2 -translate-x-1/2 rounded-full ${passing !== null && value < passing ? 'bg-[rgb(var(--state-danger-fg))]' : 'bg-[rgb(var(--tint))]'}`}
                style={{ left: place(value), bottom: `${20 + height * 10}px` }}
              />
            )
          })}
          <span aria-hidden="true" className="absolute inset-y-0 bottom-4 w-px bg-[rgb(var(--text-primary))]" style={{ left: place(average) }} />
          <span aria-hidden="true" className="absolute inset-x-0 bottom-4 h-px bg-[rgb(var(--border-primary))]" />
          <span aria-hidden="true" className="absolute bottom-0 left-0 text-xs tabular-nums text-[rgb(var(--text-secondary))]">0</span>
          <span aria-hidden="true" className="absolute right-0 bottom-0 text-xs tabular-nums text-[rgb(var(--text-secondary))]">{possible}</span>
        </div>
      </StreamCard>
    </StreamEvent>
  )
}
