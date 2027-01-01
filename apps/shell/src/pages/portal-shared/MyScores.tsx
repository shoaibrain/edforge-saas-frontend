/**
 * A student's scores (design `academics-exams-my-scores`), for the student and
 * for their family: what teachers have shared, newest first, then published
 * report cards. No class average, rank or anyone else's score. A read that
 * failed says so; it never shows as "no scores".
 *
 * Not built, each waiting on a server read: the teacher's name under a score
 * and a test still being scored by name.
 */
import { useRef, useState } from 'react'
import { useTranslation } from '@edforge/i18n'
import { useDockPlace } from '@edforge/config/dock-place'
import { formatSchoolDate, schoolToday } from '@edforge/date-utils'
import { formatGradeLabel } from '@edforge/types'
import { ErrorState, Facts, GroupedList, ListRow, MobilePageFrame, Preview, Reader, SkeletonRows, useIsPhone, type Face } from '@edforge/ui'
import { usePortalScores, type SharedScore } from '../../hooks/usePortalScores'
import { usePortalGradingPeriods } from '../../hooks/usePortalCurrentAcademicYear'
import { reportCardPage } from './report-card-page'

export interface MyScoresProps {
  studentId: string
  schoolId: string
  academicYearId?: string
  /** Set when the school year couldn't be read, so shared scores can't be asked for. */
  retryYear?: () => void
  childName?: string
  gradeLevel?: string
  schoolName?: string
  onBack: () => void
}

export function MyScores({ studentId, schoolId, academicYearId, retryYear, childName, gradeLevel, schoolName, onBack }: MyScoresProps) {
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
  const today = schoolToday()
  const thisTerm = terms.data?.find((p) => p.startDate <= today && today <= p.endDate)?.name
  // The child's record may carry no grade; a published card does.
  const grade = gradeLevel ?? cards.data?.items[0]?.studentIdentity?.gradeLevel
  const placed = [grade ? formatGradeLabel(grade) : '', thisTerm].filter(Boolean).join(' · ')

  const value = (s: SharedScore) =>
    s.isExcused ? k('excused') : s.isMissing ? k('missing') : s.earnedPoints === undefined ? k('noScore') : k('of', { score: s.earnedPoints, max: s.possiblePoints })
  const under = (s: SharedScore) => [s.courseName, s.date ? formatSchoolDate(s.date, 'monthDay') : ''].filter(Boolean).join(' · ')
  const wait = (label: string) => (
    <div role="status" aria-label={label}>
      <SkeletonRows rows={4} className="rounded-xl bg-background-secondary" />
    </div>
  )

  const list = sharing ? (
    <section className="mb-7">
      <h2 className="mx-1 mb-2 text-phone-headline font-bold">{thisTerm ? k('soFar', { term: thisTerm }) : k('shared')}</h2>
      {shared.isError || retryYear ? (
        <ErrorState title={k('sharedError')} size="card" onRetry={retryYear ?? (() => void shared.refetch())} />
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
  ) : null

  const paper = cards.data === null ? null : cards.isError ? (
    <ErrorState title={k('cardsError')} size="card" onRetry={() => void cards.refetch()} />
  ) : !cards.data ? (
    wait(k('loading'))
  ) : !cards.data.items.length ? (
    <p className="mx-1 text-phone-footnote text-text-secondary">{k('cardsEmpty')}</p>
  ) : (
    cards.data.items.map((c) => (
      <ReportCard
        key={c.cardId}
        title={titled(c.termId)}
        published={c.publishedAt ? k(childName ? 'published' : 'publishedSame', { date: formatSchoolDate(c.publishedAt, 'monthDay') }) : ''}
        open={k('open', { card: titled(c.termId) })}
        width={phone ? 300 : 320}
        page={{
          school: schoolName,
          term: titled(c.termId),
          student: c.studentIdentity?.legalName,
          grade: c.studentIdentity?.gradeLevel ? formatGradeLabel(c.studentIdentity.gradeLevel) : undefined,
          rows: c.courseScores.map((line) => [line.courseName ?? k('subject'), (line.notGraded ? undefined : line.grade) ?? k('noScore')] as const),
        }}
      />
    ))
  )

  // Beside each other once there is room, as drawn; alone, the card sits where the list would.
  const two = !phone && !!list
  const page = (
    <div className={phone ? 'pb-6' : `mx-auto w-full px-4 py-6 ${two ? 'max-w-5xl' : 'max-w-3xl'}`}>
      {phone ? null : <h1 className="large-title mt-2 text-text-primary">{title}</h1>}
      {placed ? <p className={phone ? 'mx-1 mb-3 text-phone-subhead text-text-secondary' : 'mt-1 mb-5 text-sm leading-5 text-text-secondary'}>{placed}</p> : null}
      <p className="mx-1 mb-5 text-phone-footnote text-text-secondary">{childName ? k('privateChild', { name: childName }) : k('private')}</p>
      {terms.isError ? <ErrorState title={k('termsError')} size="card" onRetry={() => void terms.refetch()} /> : null}
      {two ? (
        <div className="grid grid-cols-[minmax(0,1fr)_320px] items-start gap-6">
          <div>{list}</div>
          <div className="sticky top-18">{paper}</div>
        </div>
      ) : (
        <>
          {list}
          {paper}
        </>
      )}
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

/** One published card as the paper families got; it opens full size. */
function ReportCard({ title, published, open, width, page }: { title: string; published: string; open: string; width: number; page: Parameters<typeof reportCardPage>[0] }) {
  const tile = useRef<HTMLButtonElement>(null)
  const [reading, setReading] = useState(false)
  const face: Face = { is: 'ready', pages: [{ small: reportCardPage(page) }] }
  return (
    <section className="mb-6">
      <h2 className="mx-1 mb-2 text-phone-footnote font-semibold text-text-secondary">{title}</h2>
      <button ref={tile} type="button" className="ed-doc" aria-label={open} onClick={() => setReading(true)}>
        <span className="ed-stand">
          <Preview kind="issued" face={face} size={{ w: width }} />
        </span>
      </button>
      {/* The picture says nothing to a screen reader; this does. */}
      <ul className="sr-only" aria-label={title}>
        {page.rows.map(([subject, mark]) => (
          <li key={subject}>
            <span>{subject}</span> <span>{mark}</span>
          </li>
        ))}
      </ul>
      {published ? <p className="mx-1 mt-2 text-phone-footnote text-text-secondary">{published}</p> : null}
      {reading ? (
        <Reader
          docs={[{ kind: 'issued', face, title, meta: published, side: <Facts facts={page.rows.map(([subject, mark]) => [subject, mark])} /> }]}
          from={() => tile.current}
          onClose={() => setReading(false)}
        />
      ) : null}
    </section>
  )
}
