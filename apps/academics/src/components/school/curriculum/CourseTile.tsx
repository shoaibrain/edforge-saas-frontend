/**
 * A course in the catalog: name and code, requirement, the grades it covers
 * (grades the school does not run in warning colour), what to check, credit
 * hours and whether it is offered this year. The whole tile opens the course.
 */
import { Link } from '@tanstack/react-router'
import { AlertTriangle } from 'lucide-react'
import { cn } from '@edforge/ui'
import { sortGradeCodes } from '../../../schemas/course.form'
import type { CourseFacts } from '../../../lib/school/curriculum'
import type { CourseUsage } from './useCurriculumData'
import { CHECK_ORDER, REQUIREMENT_BADGE, creditText, gradeChipLabel, offeredText, type Translate } from './labels'

export function CourseTile({ facts, usage, t }: { facts: CourseFacts; usage: CourseUsage | undefined | null; t: Translate }) {
  const c = facts.course
  const outside = new Set(facts.outside)
  const warn = CHECK_ORDER.filter((k) => facts.checks.includes(k)).map((k) =>
    t(`school.curriculum.check.${k}`, { grades: facts.outside.join(', ') }),
  )
  const name = [c.courseName, c.courseCode].filter(Boolean).join(', ')

  return (
    <Link
      to="/curriculum/$courseId"
      params={{ courseId: c.courseId }}
      search={{ tab: undefined }}
      aria-label={name}
      className={cn(
        'flex min-w-0 flex-col gap-2.5 rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] p-4',
        'transition-shadow hover:border-[rgb(var(--area-academics-mark))] hover:shadow-md',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]',
        c.isActive === false && 'opacity-70',
      )}
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <b className="block truncate text-base font-bold text-[rgb(var(--text-primary))]">{c.courseName}</b>
          {c.courseCode && <span className="block truncate font-mono text-xs text-[rgb(var(--text-tertiary))]">{c.courseCode}</span>}
        </div>
        {c.isActive === false ? (
          <span className="inline-flex h-6 flex-none items-center rounded-md bg-[rgb(var(--background-tertiary))] px-2 text-xs font-semibold text-[rgb(var(--text-secondary))]">
            {t('school.curriculum.inactive')}
          </span>
        ) : (
          <span className={cn('inline-flex h-6 flex-none items-center rounded-md px-2 text-xs font-semibold', REQUIREMENT_BADGE[facts.requirement])}>
            {t(`school.curriculum.requirement.${facts.requirement}`)}
          </span>
        )}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {sortGradeCodes([...(c.gradeLevels ?? [])]).map((g) => (
          <span
            key={g}
            className={cn(
              'inline-flex h-6 items-center rounded-full px-2.5 text-xs font-semibold',
              outside.has(g)
                ? 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]'
                : 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-primary))]',
            )}
          >
            {gradeChipLabel(g, outside.has(g), t)}
          </span>
        ))}
      </div>
      {warn.length > 0 && (
        <span className="flex items-start gap-1.5 text-xs font-medium text-[rgb(var(--state-warning-fg))]">
          <AlertTriangle className="mt-px h-3.5 w-3.5 flex-none" aria-hidden="true" />
          {warn.join(' · ')}
        </span>
      )}
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-[rgb(var(--border-secondary))] pt-2.5 text-xs">
        <span className="text-[rgb(var(--text-secondary))]">{creditText(facts, t)}</span>
        <span className={usage ? 'font-semibold text-[rgb(var(--text-primary))]' : 'font-medium text-[rgb(var(--text-tertiary))]'}>
          {offeredText(usage, t)}
        </span>
      </div>
    </Link>
  )
}
