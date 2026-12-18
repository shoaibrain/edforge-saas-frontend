/**
 * The courses list: one row per course, grouped by subject, grade band or
 * requirement, with a checkbox to select and a chevron that opens the quick
 * look beside the list.
 */
import { ChevronRight } from 'lucide-react'
import { Checkbox, cn } from '@edforge/ui'
import { sortGradeCodes } from '../../../schemas/course.form'
import type { CourseFacts, FactGroup } from '../../../lib/school/curriculum'
import { SUBJECT_COVER } from '../../../lib/school/subject'
import { ICON_BUTTON } from '../classrooms/styles'
import type { CourseUsage } from './useCurriculumData'
import { GROUP_STYLE, REQUIREMENT_BADGE, creditText, gradeChipLabel, groupLabel, offeredText, type Translate } from './labels'

const COLUMNS = 'grid grid-cols-[28px_minmax(240px,2fr)_200px_120px_130px_minmax(220px,1fr)_36px] items-center gap-3'
const COLUMNS_COMPACT = 'grid grid-cols-[28px_minmax(200px,2fr)_minmax(200px,1fr)_36px] items-center gap-3'

export function CoursesList({
  groups,
  shown,
  selected,
  openId,
  usage,
  t,
  onToggle,
  onToggleAll,
  onOpen,
  compact = false,
}: {
  groups: FactGroup<CourseFacts>[]
  shown: CourseFacts[]
  selected: ReadonlySet<string>
  openId: string | null
  usage: ReadonlyMap<string, CourseUsage> | null
  t: Translate
  onToggle: (id: string) => void
  onToggleAll: () => void
  onOpen: (id: string) => void
  compact?: boolean
}) {
  const columns = compact ? COLUMNS_COMPACT : COLUMNS
  const ids = shown.map((x) => x.course.courseId)
  const allSelected = ids.length > 0 && ids.every((id) => selected.has(id))
  return (
    <div role="grid" aria-label={t('school.curriculum.listLabel')} className="overflow-x-auto rounded-xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))]">
      <div className="min-w-max">
      <div role="row" className={cn(columns, 'bg-[rgb(var(--background-primary))] px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]')}>
        <span role="columnheader">
          <Checkbox
            size="sm"
            checked={allSelected}
            indeterminate={!allSelected && ids.some((id) => selected.has(id))}
            onChange={onToggleAll}
            aria-label={t('school.curriculum.selectAllShown')}
          />
        </span>
        <span role="columnheader">{t('school.curriculum.col.course')}</span>
        {!compact && <span role="columnheader">{t('school.curriculum.col.grades')}</span>}
        {!compact && <span role="columnheader">{t('school.curriculum.requirementLabel')}</span>}
        {!compact && <span role="columnheader">{t('school.curriculum.col.credits')}</span>}
        <span role="columnheader">{t('school.curriculum.key.thisYear')}</span>
        <span role="columnheader"><span className="sr-only">{t('school.curriculum.col.open')}</span></span>
      </div>
      {groups.map((g) => {
        const label = groupLabel(g, t)
        const style = g.kind === 'subject' && g.value ? GROUP_STYLE[g.value as keyof typeof GROUP_STYLE] : null
        return (
          <div key={g.key} role="rowgroup">
            {label && (
              <div role="row" className="flex items-center gap-2 border-t border-[rgb(var(--border-secondary))] bg-[rgb(var(--area-academics-soft)/0.3)] px-4 py-2 text-sm font-semibold text-[rgb(var(--text-primary))]">
                <span role="columnheader" className="flex items-center gap-2">
                  {style && (
                    <span className={cn('grid h-6 w-6 place-items-center rounded-md', SUBJECT_COVER[style.tone])} aria-hidden="true">
                      <style.icon className="h-3.5 w-3.5" />
                    </span>
                  )}
                  {label} <span className="font-medium text-[rgb(var(--text-tertiary))]">· {g.facts.length}</span>
                </span>
              </div>
            )}
            {g.facts.map((x) => (
              <Row
                key={`${g.key}:${x.course.courseId}`}
                facts={x}
                usage={usage ? usage.get(x.course.courseId) : null}
                t={t}
                columns={columns}
                compact={compact}
                selected={selected.has(x.course.courseId)}
                open={openId === x.course.courseId}
                onToggle={() => onToggle(x.course.courseId)}
                onOpen={() => onOpen(x.course.courseId)}
              />
            ))}
          </div>
        )
      })}
      </div>
    </div>
  )
}

function Row({
  facts,
  usage,
  t,
  columns,
  compact,
  selected,
  open,
  onToggle,
  onOpen,
}: {
  facts: CourseFacts
  usage: CourseUsage | undefined | null
  t: Translate
  columns: string
  compact: boolean
  selected: boolean
  open: boolean
  onToggle: () => void
  onOpen: () => void
}) {
  const c = facts.course
  const outside = new Set(facts.outside)
  const name = [c.courseName, c.courseCode].filter(Boolean).join(' ')
  return (
    <div
      role="row"
      className={cn(
        columns,
        'border-t border-[rgb(var(--border-secondary))] px-4 py-2.5 hover:bg-[rgb(var(--background-primary))]',
        (open || selected) && 'bg-[rgb(var(--area-academics-soft)/0.5)]',
      )}
    >
      <span role="gridcell">
        <Checkbox size="sm" checked={selected} onChange={onToggle} aria-label={t('school.curriculum.select', { name })} />
      </span>
      <span role="gridcell" className="flex min-w-0 flex-col">
        <span className="truncate font-semibold text-[rgb(var(--text-primary))]">
          {c.courseName}
          {c.isActive === false && <span className="ml-2 text-xs font-medium text-[rgb(var(--text-tertiary))]">{t('school.curriculum.inactive')}</span>}
          {facts.checks.length > 0 && (
            <span className="ml-2 text-xs font-semibold text-[rgb(var(--state-warning-fg))]">{t('school.curriculum.toCheckCount', { count: facts.checks.length })}</span>
          )}
        </span>
        {c.courseCode && <span className="truncate font-mono text-xs text-[rgb(var(--text-tertiary))]">{c.courseCode}</span>}
      </span>
      {!compact && (
        <span role="gridcell" className="flex flex-wrap gap-1">
          {sortGradeCodes([...(c.gradeLevels ?? [])]).map((g) => (
            <span
              key={g}
              className={cn(
                'inline-flex h-6 items-center rounded-full px-2 text-xs font-semibold',
                outside.has(g) ? 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]' : 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-primary))]',
              )}
            >
              {gradeChipLabel(g, outside.has(g), t)}
            </span>
          ))}
        </span>
      )}
      {!compact && (
        <span role="gridcell">
          <span className={cn('inline-flex h-6 items-center rounded-md px-2 text-xs font-semibold', REQUIREMENT_BADGE[facts.requirement])}>
            {t(`school.curriculum.requirement.${facts.requirement}`)}
          </span>
        </span>
      )}
      {!compact && <span role="gridcell" className="text-sm tabular-nums text-[rgb(var(--text-secondary))]">{creditText(facts, t)}</span>}
      <span role="gridcell" className={cn('truncate text-sm', usage ? 'font-semibold text-[rgb(var(--text-primary))]' : 'font-medium text-[rgb(var(--text-tertiary))]')}>
        {offeredText(usage, t)}
      </span>
      <span role="gridcell">
        <button
          type="button"
          onClick={onOpen}
          data-course-open={c.courseId}
          aria-expanded={open}
          aria-controls={open ? 'course-quick-look' : undefined}
          aria-label={t('school.curriculum.quickLookAt', { name })}
          className={ICON_BUTTON}
        >
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </span>
    </div>
  )
}
