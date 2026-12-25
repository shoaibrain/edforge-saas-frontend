/**
 * A student's scores (design `academics-exams-my-scores`), for the student and
 * for their family: what teachers have shared, newest first, then published
 * report cards. No class average, rank or anyone else's score. A read that
 * failed says so; it never shows as "no scores".
 *
 * Not built, each waiting on a server read: the teacher's name under a score,
 * a test still being scored by name, and the report card drawn as the paper.
 */
import { useTranslation } from '@edforge/i18n'
import { useDockPlace } from '@edforge/config/dock-place'
import { formatSchoolDate } from '@edforge/date-utils'
import { ErrorState, GroupedList, ListRow, MobilePageFrame, SkeletonRows, useIsPhone } from '@edforge/ui'
import { usePortalScores, type SharedScore } from '../../hooks/usePortalScores'
import { usePortalGradingPeriods } from '../../hooks/usePortalCurrentAcademicYear'

export function MyScores({ studentId, schoolId, academicYearId, childName, onBack }: { studentId: string; schoolId: string; academicYearId?: string; childName?: string; onBack: () => void }) {
  const { t } = useTranslation('portal')
  const k = (key: string, o?: Record<string, unknown>) => String(t(`myScores.${key}`, o as never))
  const phone = useIsPhone()
  // In the hand the way back is the dock's; on desktop it is the breadcrumb.
  useDockPlace({ shape: 'record', kind: 'ReportCard', back: { label: k('back'), onPress: onBack } })
  const title = childName ? k('childTitle', { name: childName }) : k('title')
  const { sharing, shared, cards } = usePortalScores(studentId, schoolId, academicYearId)
  // A card is named after its term; the card read itself carries no name.
  const terms = usePortalGradingPeriods(schoolId, academicYearId ?? '')
  const titled = (termId: string | undefined) => {
    const term = terms.data?.find((p) => p.id === termId)?.name
    return term ? k('cardTitle', { term }) : k('card')
  }

  const value = (s: SharedScore) =>
    s.isExcused ? k('excused') : s.isMissing ? k('missing') : s.earnedPoints === undefined ? k('noScore') : k('of', { score: s.earnedPoints, max: s.possiblePoints })
  const under = (s: SharedScore) => [s.courseName, s.date ? formatSchoolDate(s.date, 'monthDay') : ''].filter(Boolean).join(' · ')
  const wait = (label: string) => (
    <div role="status" aria-label={label}>
      <SkeletonRows rows={4} className="rounded-xl bg-background-secondary" />
    </div>
  )

  const page = (
    <div className={phone ? 'pb-6' : 'mx-auto w-full max-w-3xl px-4 py-6'}>
      {phone ? null : <h1 className="large-title mb-1 mt-2 text-text-primary">{title}</h1>}
      <p className="mx-1 mb-5 text-phone-footnote text-text-secondary">{childName ? k('privateChild', { name: childName }) : k('private')}</p>

      {sharing ? (
        <section className="mb-7">
          <h2 className="mx-1 mb-2 text-phone-headline font-bold">{k('shared')}</h2>
          {shared.isError ? (
            <ErrorState title={k('sharedError')} size="card" onRetry={() => void shared.refetch()} />
          ) : !shared.data ? (
            wait(k('loading'))
          ) : !shared.data.items.length ? (
            <p className="mx-1 text-phone-footnote text-text-secondary">{k('sharedEmpty')}</p>
          ) : (
            <GroupedList aria-label={k('shared')}>
              {shared.data.items.map((s) => (
                <ListRow key={`${s.sectionId}|${s.assignmentId}`} title={s.name} subtitle={under(s)} value={value(s)} />
              ))}
            </GroupedList>
          )}
        </section>
      ) : null}

      <section>
        <h2 className="mx-1 mb-2 text-phone-headline font-bold">{k('cards')}</h2>
        {cards.isError ? (
          <ErrorState title={k('cardsError')} size="card" onRetry={() => void cards.refetch()} />
        ) : !cards.data ? (
          wait(k('loading'))
        ) : !cards.data.items.length ? (
          <p className="mx-1 text-phone-footnote text-text-secondary">{k('cardsEmpty')}</p>
        ) : (
          cards.data.items.map((c) => {
            const published = c.publishedAt ? k('published', { date: formatSchoolDate(c.publishedAt, 'monthDay') }) : ''
            return (
              <div key={c.cardId} className="mb-4">
                <h3 className="mx-1 mb-2 text-phone-subhead font-bold">{titled(c.termId)}</h3>
                <GroupedList aria-label={titled(c.termId)}>
                  {c.courseScores.map((line) => (
                    <ListRow key={line.examCourseId} title={line.courseName ?? k('subject')} value={line.notGraded ? k('noScore') : line.grade} />
                  ))}
                </GroupedList>
                {published ? <p className="mx-1 mt-2 text-phone-footnote text-text-secondary">{published}</p> : null}
              </div>
            )
          })
        )}
      </section>
    </div>
  )
  return phone ? (
    <MobilePageFrame chrome="pushed" title={title} back={{ label: k('back'), onPress: onBack }} className="min-h-dvh">
      {page}
    </MobilePageFrame>
  ) : (
    page
  )
}
