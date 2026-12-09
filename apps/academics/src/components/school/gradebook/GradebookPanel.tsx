/**
 * The Gradebook quick panel (?tab=gradebook&sel=<id>): a classroom's letters
 * so far ("Not judged" for pre-primary while it is not judged), its
 * assessments with blanks, students with zero on everything and
 * categories with no assessment, with links into the classroom's Progress
 * page, where marks are recorded and the term is finalized. Who has zero on
 * everything, and which categories have no assessment, come from the
 * classroom's own grades (`book`), which the table's summary does not carry.
 */
import { useEffect, useMemo, useRef, type KeyboardEvent } from 'react'
import { Link } from '@tanstack/react-router'
import { AlertTriangle, X } from 'lucide-react'
import { cn } from '@edforge/ui'
import { useAcademicsI18n } from '../../../lib/i18n'
import type { ClassroomRow } from '../../../lib/school/classrooms'
import { classroomDetail } from '../../../lib/school/gradebook'
import { classroomMarks } from '../../../lib/school/marks'
import type { ClassroomBook, PolicyInfo } from '../classrooms/useClassroomsData'
import { ICON_BUTTON } from '../classrooms/styles'

const BUTTON = 'inline-flex h-8 items-center rounded-lg px-3 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]'

export function GradebookPanel({
  row,
  book,
  policy,
  termName,
  termId,
  canRecord,
  onClose,
}: {
  row: ClassroomRow
  book: ClassroomBook | null
  policy: PolicyInfo | null
  termName: string
  termId: string | null
  canRecord: boolean
  onClose: () => void
}) {
  const { t } = useAcademicsI18n()
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    heading.current?.focus()
  }, [row.id])

  const m = row.marks
  const detail = useMemo(() => {
    if (!book || !m) return null
    const weighted = (policy?.categoryWeights ?? []).filter((c) => typeof c.weight === 'number' && c.weight > 0).map((c) => c.categoryId)
    const own = classroomMarks({ roster: book.roster, grades: book.grades, passMark: null, prePrimary: row.prePrimary, weightedCategoryIds: weighted, windowOpen: true })
    return classroomDetail({ roster: book.roster, grades: book.grades, policy, zeroOnEverything: own.zeroOnEverything, missingCategoryIds: own.missingCategories })
  }, [book, m, policy, row.prePrimary])
  const params = { sectionId: row.id }
  const progress = (extra: Record<string, string | undefined>) => ({ tab: 'progress', term: termId ?? undefined, ...extra }) as never
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return
    e.stopPropagation()
    onClose()
  }

  return (
    <aside
      aria-labelledby="gradebook-panel-name"
      onKeyDown={onKeyDown}
      className="overflow-hidden rounded-2xl border border-[rgb(var(--border-primary)/0.35)] bg-[rgb(var(--background-secondary))] shadow-lg xl:max-h-[calc(100vh-var(--shell-topbar-h,4rem)-3rem)] xl:overflow-y-auto"
    >
      <div className="flex items-start gap-3 border-b border-[rgb(var(--border-secondary))] px-5 pb-4 pt-5">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h2 id="gradebook-panel-name" ref={heading} tabIndex={-1} className="text-lg font-bold text-[rgb(var(--text-primary))] !outline-none">
            {row.title}
          </h2>
          <span className="text-sm text-[rgb(var(--text-tertiary))]">{t('school.gradebook.panel.sub', { term: termName, count: row.enrolled, teacher: row.teacherName })}</span>
        </div>
        <button type="button" onClick={onClose} aria-label={t('school.classrooms.closeQuickLook')} className={ICON_BUTTON}>
          <X className="h-4.5 w-4.5" aria-hidden="true" />
        </button>
      </div>

      {!detail ? (
        <div className="px-5 py-6"><span className="block h-4 w-2/3 animate-pulse rounded bg-[rgb(var(--background-tertiary))]" aria-hidden="true" /></div>
      ) : (
        <>
          {detail.zeroNames.length > 0 && (
            <div className="flex gap-3 border-b border-[rgb(var(--border-secondary))] bg-[rgb(var(--crayon-red-soft))] px-5 py-3.5 text-sm text-[rgb(var(--crayon-red-ink))]">
              <AlertTriangle className="mt-0.5 h-4 w-4 flex-none" aria-hidden="true" />
              <span>
                <b className="block font-semibold">{t('school.gradebook.panel.zero', { count: detail.zeroNames.length })}</b>
                {detail.zeroNames.join(', ')}. {t('school.gradebook.panel.zeroHint')}
              </span>
            </div>
          )}

          <div className="flex flex-col gap-2.5 border-b border-[rgb(var(--border-secondary))] px-5 py-4">
            <div className="flex items-center gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">{t('school.gradebook.panel.letters')}</h3>
              <span className="flex-1" />
              {m?.classAverage != null && <span className="text-sm text-[rgb(var(--text-tertiary))]">{t('school.gradebook.panel.average', { avg: m.classAverage.toFixed(1) })}</span>}
            </div>
            {row.prePrimary ? (
              <p className="flex flex-col gap-0.5 text-sm">
                <b className="font-semibold text-[rgb(var(--crayon-violet-ink))]">{t('school.gradebook.notJudged')}</b>
                <span className="text-xs text-[rgb(var(--text-tertiary))]">{t('school.gradebook.panel.prePrimary')}</span>
              </p>
            ) : detail.letters.length === 0 ? (
              <p className="text-sm text-[rgb(var(--text-tertiary))]">{t('school.marks.none')}</p>
            ) : (
              <ul className="flex flex-wrap gap-1.5">
                {detail.letters.map((l) => (
                  <li
                    key={l.letter}
                    className={cn(
                      'flex min-w-12 flex-col items-center rounded-lg px-2.5 py-1.5',
                      l.passing ? 'bg-[rgb(var(--crayon-teal-soft))] text-[rgb(var(--crayon-teal-ink))]' : 'bg-[rgb(var(--crayon-red-soft))] text-[rgb(var(--crayon-red-ink))]',
                    )}
                  >
                    <b className="text-sm font-bold">{l.letter}</b>
                    <span className="text-xs tabular-nums">{l.count}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex flex-col gap-2 border-b border-[rgb(var(--border-secondary))] px-5 py-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">{t('school.gradebook.panel.assessments')}</h3>
            {detail.assessments.length === 0 ? (
              <p className="text-sm text-[rgb(var(--text-tertiary))]">{t('school.gradebook.noAssessments')}</p>
            ) : (
              <ul className="flex flex-col gap-1.5">
                {detail.assessments.map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-3 text-sm">
                    <span className="min-w-0 truncate text-[rgb(var(--text-primary))]">
                      {a.name}
                      {a.categoryName && <span className="text-[rgb(var(--text-tertiary))]"> · {a.categoryName}</span>}
                    </span>
                    <span className={cn('whitespace-nowrap tabular-nums', a.blanks > 0 ? 'font-semibold text-[rgb(var(--state-warning-fg))]' : 'text-[rgb(var(--text-secondary))]')}>
                      {t('school.gradebook.enteredOf', { entered: a.entered, cells: a.total })}
                      {a.blanks > 0 && ` · ${t('school.marks.blanksOnly', { count: a.blanks })}`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {detail.missingCategories.length > 0 && (
              <p className="text-xs text-[rgb(var(--text-tertiary))]">{t('school.gradebook.panel.missing', { names: detail.missingCategories.join(', '), count: detail.missingCategories.length })}</p>
            )}
          </div>
        </>
      )}

      <div className="flex flex-wrap items-center gap-2 px-5 py-4">
        <Link to="/classrooms/$sectionId" params={params} search={progress({ lens: 'marks', focus: 'blank' })} className={cn(BUTTON, 'bg-[rgb(var(--action-primary-bg))] text-[rgb(var(--action-primary-fg))] hover:bg-[rgb(var(--action-primary-bg-hover))]')}>
          {t('school.gradebook.panel.openMarks')}
        </Link>
        {canRecord && (
          <Link to="/classrooms/$sectionId" params={params} search={progress({})} className={cn(BUTTON, 'border border-[rgb(var(--border-primary)/0.5)] text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))]')}>
            {t('school.classrooms.record')}
          </Link>
        )}
        <Link to="/classrooms/$sectionId" params={params} search={progress({ mode: 'finalize' })} className="text-sm font-semibold text-[rgb(var(--crayon-violet-ink))] hover:underline">
          {t('school.gradebook.panel.finalize')}
        </Link>
      </div>
    </aside>
  )
}
