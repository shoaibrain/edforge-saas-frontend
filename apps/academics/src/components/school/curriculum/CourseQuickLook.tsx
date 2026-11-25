/**
 * The course quick look beside the list (?sel=<id>): this year's classrooms
 * of the course, its classification, standards and description,
 * with the course's actions (Make inactive, or Make active for an inactive
 * course; Archive, or Unarchive for an archived one, when `onArchive` is
 * given). Esc closes it and returns focus to the row.
 */
import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { Menu, MenuButton, MenuItem, MenuItems } from '@headlessui/react'
import { AlertTriangle, MoreHorizontal, X } from 'lucide-react'
import { cn } from '@edforge/ui'
import type { CourseFacts } from '../../../lib/school/curriculum'
import type { CourseStandardIds, CourseWave1 } from '../../../types/wave1'
import { SUBJECT_COVER } from '../../../lib/school/subject'
import { ACADEMIC_SUBJECT_OPTIONS, CURRICULUM_OPTIONS, getDurationLabel, sortGradeCodes } from '../../../schemas/course.form'
import { ICON_BUTTON } from '../classrooms/styles'
import type { CourseClassroom } from './useCurriculumData'
import { CHECK_ORDER, GROUP_STYLE, REQUIREMENT_BADGE, creditText, gradeChipLabel, type Translate } from './labels'

const BUTTON = 'inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]'
const OUTLINE = cn(BUTTON, 'border border-[rgb(var(--border-primary)/0.5)] text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))]')
const GHOST = cn(BUTTON, 'text-[rgb(var(--text-secondary))] hover:bg-[rgb(var(--background-tertiary))] hover:text-[rgb(var(--text-primary))]')
const MENU_ITEM = 'flex h-9 items-center rounded-lg px-2.5 text-left text-sm data-[focus]:bg-[rgb(var(--background-tertiary))]'

function Block({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2.5 border-b border-[rgb(var(--border-secondary))] px-5 py-4">
      <div className="flex items-center gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">{title}</h3>
        <span className="flex-1" />
        {aside}
      </div>
      {children}
    </div>
  )
}

function Line({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 text-sm">
      <span className="text-[rgb(var(--text-secondary))]">{label}</span>
      <b className="text-right font-semibold text-[rgb(var(--text-primary))]">{children}</b>
    </div>
  )
}

export function CourseQuickLook({
  facts,
  classrooms,
  yearName,
  courseName,
  canEdit,
  canOpenClassroom,
  onSetActive,
  onArchive,
  onClose,
  t,
}: {
  facts: CourseFacts<CourseWave1>
  classrooms: readonly CourseClassroom[]
  yearName: string | null
  courseName: (courseId: string) => string | null
  canEdit: boolean
  canOpenClassroom: boolean
  onSetActive: (isActive: boolean) => void
  /** Missing while archiving is switched off (acadCourseArchive). */
  onArchive?: (archive: boolean) => void
  onClose: () => void
  t: Translate
}) {
  const c = facts.course
  const archived = c.archived === true
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    heading.current?.focus()
  }, [c.courseId])

  const { tone, icon: Glyph } = GROUP_STYLE[facts.group]
  const outside = new Set(facts.outside)
  const subject = ACADEMIC_SUBJECT_OPTIONS.find((o) => o.value === c.academicSubject)?.label
  const curriculum = CURRICULUM_OPTIONS.find((o) => o.value === c.curriculumRef)?.label
  const runs = [c.typicalDuration ? getDurationLabel(c.typicalDuration) : null, c.periodsPerWeek ? t('school.curriculum.ql.periods', { count: c.periodsPerWeek }) : null]
    .filter(Boolean)
    .join(' · ')
  const needs = (c.prerequisites ?? []).map((id) => courseName(id) ?? id)
  const listed = (c as CourseStandardIds).learningStandardIds?.length ?? 0
  const standards = [
    listed > 0 ? t('school.curriculum.ql.standardsListed', { count: listed }) : null,
    c.standards?.length ? t('school.curriculum.ql.standardsCopied', { count: c.standards.length }) : null,
  ].filter((x): x is string => x !== null)
  const params = { courseId: c.courseId }
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return
    e.stopPropagation()
    onClose()
  }

  return (
    <aside
      id="course-quick-look"
      aria-labelledby="course-quick-look-name"
      onKeyDown={onKeyDown}
      className="overflow-hidden rounded-2xl border border-[rgb(var(--border-primary)/0.35)] bg-[rgb(var(--background-secondary))] shadow-lg xl:max-h-[calc(100vh-var(--shell-topbar-h,4rem)-3rem)] xl:overflow-y-auto"
    >
      <div className="flex items-start gap-3.5 border-b border-[rgb(var(--border-secondary))] px-5 pb-4 pt-5">
        <span className={cn('grid h-12 w-12 flex-none place-items-center rounded-2xl', SUBJECT_COVER[tone])} aria-hidden="true">
          <Glyph className="h-6 w-6" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h2 id="course-quick-look-name" ref={heading} tabIndex={-1} className="text-lg font-bold text-[rgb(var(--text-primary))] !outline-none">
            {c.courseName}
          </h2>
          <span className="truncate text-sm text-[rgb(var(--text-tertiary))]">{[c.courseCode, subject].filter(Boolean).join(' · ')}</span>
          <span className="mt-0.5 flex flex-wrap items-center gap-1.5">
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
            <span className={cn('inline-flex h-6 items-center rounded-md px-2 text-xs font-semibold', REQUIREMENT_BADGE[facts.requirement])}>
              {t(`school.curriculum.requirement.${facts.requirement}`)}
            </span>
            <span
              className={cn(
                'inline-flex h-6 items-center rounded-md px-2 text-xs font-semibold',
                c.isActive !== false ? 'bg-[rgb(var(--crayon-teal-soft))] text-[rgb(var(--crayon-teal-ink))]' : 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]',
              )}
            >
              {c.isActive !== false ? t('school.curriculum.statusOption.active') : t('school.curriculum.inactive')}
            </span>
            {archived && (
              <span className="inline-flex h-6 items-center rounded-md bg-[rgb(var(--background-tertiary))] px-2 text-xs font-semibold text-[rgb(var(--text-secondary))]">
                {t('school.curriculum.statusOption.archived')}
              </span>
            )}
          </span>
        </div>
        <button type="button" onClick={onClose} aria-label={t('school.curriculum.closeQuickLook')} className={ICON_BUTTON}>
          <X className="h-4.5 w-4.5" aria-hidden="true" />
        </button>
      </div>

      {facts.checks.length > 0 && (
        <div className="flex flex-col gap-1.5 border-b border-[rgb(var(--border-secondary))] bg-[rgb(var(--state-warning-bg))] px-5 py-3">
          {CHECK_ORDER.filter((k) => facts.checks.includes(k)).map((k) => (
            <span key={k} className="flex items-start gap-1.5 text-sm font-medium text-[rgb(var(--state-warning-fg))]">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 flex-none" aria-hidden="true" />
              {t(`school.curriculum.check.${k}`, { grades: facts.outside.join(', ') })}
            </span>
          ))}
        </div>
      )}

      <Block title={t('school.curriculum.ql.offered')} aside={yearName ? <span className="text-sm text-[rgb(var(--text-tertiary))]">{yearName}</span> : undefined}>
        {classrooms.length === 0 ? (
          <p className="text-sm text-[rgb(var(--text-tertiary))]">{t('school.curriculum.notOffered')}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {classrooms.map((r) => (
              <li key={r.sectionId}>
                <Link
                  to="/classrooms/$sectionId"
                  params={{ sectionId: r.sectionId }}
                  className="flex items-center gap-2.5 rounded-lg text-sm hover:bg-[rgb(var(--background-primary))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]"
                >
                  <span className="flex min-w-0 flex-1 flex-col">
                    <b className="truncate font-semibold text-[rgb(var(--text-primary))]">{r.title}</b>
                    <span className="truncate text-xs text-[rgb(var(--text-tertiary))]">{[r.teacherName, r.period].filter(Boolean).join(' · ') || '—'}</span>
                  </span>
                  <span className="tabular-nums text-[rgb(var(--text-secondary))]">{r.max ? `${r.enrolled} / ${r.max}` : r.enrolled}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {canOpenClassroom && c.isActive !== false && !archived && (
          <Link to="/classrooms/create" className="self-start text-sm font-semibold text-[rgb(var(--crayon-violet-ink))] hover:underline">
            {t('school.curriculum.ql.openClassroom')}
          </Link>
        )}
      </Block>

      <Block title={t('school.curriculum.ql.classification')}>
        <Line label={t('school.curriculum.ql.subject')}>{subject ?? t('school.curriculum.ql.notSet')}</Line>
        <Line label={t('school.curriculum.ql.curriculum')}>{curriculum ?? t('school.curriculum.ql.notSet')}</Line>
        <Line label={t('school.curriculum.col.credits')}>{creditText(facts, t)}</Line>
        {runs && <Line label={t('school.curriculum.ql.runs')}>{runs}</Line>}
        {needs.length > 0 && <Line label={t('school.curriculum.ql.needs')}>{needs.join(', ')}</Line>}
      </Block>

      <Block title={t('school.curriculum.ql.standards')}>
        <p className="text-sm text-[rgb(var(--text-secondary))]">{standards.join(' · ') || t('school.curriculum.ql.standardsNone')}</p>
        <Link to="/curriculum" search={{ tab: 'standards' }} className="self-start text-sm font-semibold text-[rgb(var(--crayon-violet-ink))] hover:underline">
          {t('school.curriculum.ql.openStandards')}
        </Link>
      </Block>

      {c.description && (
        <Block title={t('school.curriculum.ql.description')}>
          <p className="text-sm text-[rgb(var(--text-secondary))]">{c.description}</p>
        </Block>
      )}

      <div className="flex items-center gap-2 px-5 py-4">
        <Link to="/curriculum/$courseId" params={params} search={{ tab: undefined }} className={OUTLINE}>
          {t('school.curriculum.ql.openCourse')}
        </Link>
        {canEdit && (
          <Link to="/curriculum/$courseId/edit" params={params} className={GHOST}>
            {t('school.curriculum.ql.edit')}
          </Link>
        )}
        <span className="flex-1" />
        {canEdit && (
          <Menu as="div" className="relative">
            <MenuButton aria-label={t('school.curriculum.ql.more', { name: c.courseName })} className={ICON_BUTTON}>
              <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
            </MenuButton>
            <MenuItems
              anchor="top end"
              className="z-50 flex min-w-48 flex-col gap-0.5 rounded-xl bg-[rgb(var(--background-secondary))] p-1.5 shadow-lg ring-1 ring-[rgb(var(--border-primary)/0.3)] focus:outline-none"
            >
              {!archived && (
                <MenuItem>
                  {c.isActive !== false ? (
                    <button type="button" onClick={() => onSetActive(false)} className={cn(MENU_ITEM, 'text-[rgb(var(--state-danger-fg))]')}>
                      {t('school.curriculum.makeInactive')}
                    </button>
                  ) : (
                    <button type="button" onClick={() => onSetActive(true)} className={cn(MENU_ITEM, 'text-[rgb(var(--text-primary))]')}>
                      {t('school.curriculum.makeActive')}
                    </button>
                  )}
                </MenuItem>
              )}
              {onArchive && (
                <MenuItem>
                  {archived ? (
                    <button type="button" onClick={() => onArchive(false)} className={cn(MENU_ITEM, 'text-[rgb(var(--text-primary))]')}>
                      {t('school.curriculum.unarchive')}
                    </button>
                  ) : (
                    <button type="button" onClick={() => onArchive(true)} className={cn(MENU_ITEM, 'text-[rgb(var(--state-danger-fg))]')}>
                      {t('school.curriculum.archiveCourse')}
                    </button>
                  )}
                </MenuItem>
              )}
            </MenuItems>
          </Menu>
        )}
      </div>
    </aside>
  )
}
