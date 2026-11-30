/**
 * Records that may be the same child, from the server's duplicate check
 * (shown with "may be duplicates" picked): each pair with how sure the match
 * is and why, and Preview merge. Twins can match, so nothing merges without
 * a preview.
 */
import { Button, Skeleton, cn } from '@edforge/ui'
import type { DuplicatePair } from '../../../lib/school/merge'
import { statusGroup } from '../../../lib/school/students'
import type { DuplicateCandidateStudent } from '../../../types/wave1'
import { gradeName } from '../curriculum/labels'

type Translate = (key: string, values?: Record<string, unknown>) => string

export interface DuplicateReviewProps {
  pairs: readonly DuplicatePair[]
  loading: boolean
  failed: boolean
  onRetry: () => void
  /** Merging needs the students delete permission, the dry run too. */
  canPreview: boolean
  t: Translate
  onPreview: (pair: DuplicatePair) => void
}

export function DuplicateReview({ pairs, loading, failed, onRetry, canPreview, t, onPreview }: DuplicateReviewProps) {
  return (
    <section aria-labelledby="dupes-h" className="flex flex-col gap-3 rounded-xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] px-4 py-3.5">
      <div>
        <h2 id="dupes-h" className="text-sm font-semibold text-[rgb(var(--text-primary))]">{t('school.students.dupes.title')}</h2>
        <p className="mt-0.5 text-sm text-[rgb(var(--text-secondary))]">{t('school.students.dupes.body')}</p>
      </div>
      {loading ? (
        <div className="flex flex-col gap-2" aria-busy="true">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : failed ? (
        <p className="flex flex-wrap items-center gap-x-3 text-sm text-[rgb(var(--state-danger-fg))]">
          {t('school.students.dupes.failed')}
          <Button variant="link" size="sm" className="h-auto px-0" onClick={onRetry}>{t('school.students.dupes.retry')}</Button>
        </p>
      ) : pairs.length === 0 ? (
        <p className="text-sm text-[rgb(var(--text-secondary))]">{t('school.students.dupes.empty')}</p>
      ) : (
        <ul aria-label={t('school.students.dupes.list')} className="flex flex-col divide-y divide-[rgb(var(--border-secondary))]">
          {pairs.map((pair) => (
            <li key={pair.key} className="flex flex-wrap items-center gap-3 py-2.5">
              <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1.5">
                <Person s={pair.students[0]} t={t} />
                <span aria-hidden="true" className="text-[rgb(var(--text-tertiary))]">≈</span>
                <Person s={pair.students[1]} t={t} />
              </span>
              <span className="flex flex-col items-start gap-0.5 text-xs text-[rgb(var(--text-secondary))]">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[rgb(var(--text-primary))]">
                  <span aria-hidden="true" className={cn('h-2 w-2 rounded-full', pair.confidence === 'high' ? 'bg-[rgb(var(--state-danger-fg))]' : 'bg-[rgb(var(--state-warning-fg))]')} />
                  {t(`school.students.dupes.confidence.${pair.confidence}`)}
                </span>
                {pair.reasons.map((r) => t(`school.students.dupes.reason.${r}`)).join(' · ')}
              </span>
              {canPreview && (
                <Button variant="outline" size="sm" onClick={() => onPreview(pair)}>{t('school.students.dupes.preview')}</Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function Person({ s, t }: { s: DuplicateCandidateStudent; t: Translate }) {
  return (
    <span className="flex min-w-0 flex-col">
      <b className="truncate text-sm font-semibold text-[rgb(var(--text-primary))]">{s.firstName} {s.lastName}</b>
      <span className="truncate text-xs text-[rgb(var(--text-tertiary))]">
        {[s.studentNumber, gradeName(s.currentGradeLevel, t), t(`school.students.status.${statusGroup(s.status)}`)].filter(Boolean).join(' · ')}
      </span>
    </span>
  )
}
