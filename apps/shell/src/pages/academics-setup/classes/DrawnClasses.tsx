/**
 * The drawn Grades and classes settings page (shell-settings-grades-classes):
 * the school's grades in two sentences and its classes by grade. A single
 * grade opens the grade form; everything else opens the planner (`?manage`)
 * until the settings editors are drawn. The drawn class rules and scope lines
 * are left out: the server holds no value for them.
 */
import { Link } from '@tanstack/react-router'
import { ChevronRight, GraduationCap, IdCard } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { useDockPlace } from '@edforge/config/dock-place'
import {
  ErrorState,
  PageHead,
  ReadOnlyLine,
  SettingsFoot,
  SettingsPage,
  SettingsRule,
  SettingsRules,
  SettingsSection,
  SettingsSkeleton,
  focusRingInset,
  useBreakpoint,
} from '@edforge/ui'
import { useActiveSchool } from '@/lib/shell-context'
import type { ClassesData } from './useClassesData'
import { drawnGradeLines, type DrawnGradeLine } from './drawn'
import { useClassesText } from './parts'
import { NEW_GRADE } from './search'

const PATH = '/academics/setup/classes'
const to = (search: Record<string, unknown>) => ({ to: PATH, search: search as never })
const PLANNER = to({ manage: true })
const rowClass = `flex min-h-14 items-center gap-3 px-4 py-2 text-[rgb(var(--text-primary))] no-underline ${focusRingInset}`

export function DrawnClassesPage({ data, canOpen, canAdd }: { data: ClassesData; canOpen: boolean; canAdd: boolean }) {
  const { k, n, language } = useClassesText()
  const { t } = useTranslation('nav')
  const { activeSchool } = useActiveSchool()
  const phone = useBreakpoint() === 'phone'
  useDockPlace({ shape: 'record', kind: 'SchoolSettings', back: { label: t('settings'), href: '/settings' } })

  const { rows, totals } = data
  const list = new Intl.ListFormat(language, { type: 'conjunction' })
  const first = rows[0]?.name
  const last = rows[rows.length - 1]?.name
  const grades = k('gradesCount', { count: rows.length, n: n(rows.length) })
  const names = `${rows.slice(0, 3).map((r) => r.name).join(', ')}${rows.length > 3 ? '…' : ''}`

  const title = (line: DrawnGradeLine) =>
    line.grades.length === 1
      ? line.grades[0]!.name
      : k('stageSpan', { first: line.grades[0]!.name, last: line.grades[line.grades.length - 1]!.name })

  const detail = (line: DrawnGradeLine) => {
    if (!line.classes) return ''
    if (line.classes.length === 0) return k('drawn.noClass')
    if (line.classes.length === 1) return line.missingTeacher ? k('drawn.noTeacher') : (line.teacher ?? '')
    const count = k('classesCount', { count: line.classes.length, n: n(line.classes.length) })
    const text = k(line.grades.length > 1 ? 'drawn.each' : 'drawn.named', { classes: count, names: list.format(line.classes) })
    return line.missingTeacher ? `${text} · ${k('drawn.noTeacher')}` : text
  }

  const heading = totals
    ? `${k('classesCount', { count: totals.classrooms, n: n(totals.classrooms) })}, ${k('studentsCount', { count: totals.students, n: n(totals.students) })}`
    : k('drawn.classes')

  return (
    <SettingsPage busy={data.isLoading} head={<PageHead title={k('title')} sub={activeSchool?.name} className={phone ? '[&>div]:mt-0' : undefined} />}>
      {data.isLoading ? (
        <SettingsSkeleton />
      ) : data.isError ? (
        <ErrorState title={k('loadFailed')} description={k('loadFailedBody')} onRetry={data.retry} />
      ) : rows.length === 0 ? (
        <div className="flex flex-col items-start gap-2 rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] p-4">
          <b>{k('empty.title')}</b>
          <span className="text-[rgb(var(--text-secondary))]">{k('empty.body')}</span>
          {canAdd && (
            <Link {...to({ grade: NEW_GRADE })} className="ef-btn filled touch">
              {k('addGrade')}
            </Link>
          )}
        </div>
      ) : (
        <>
          <SettingsSection title={k('drawn.grades')}>
            <SettingsRules>
              <SettingsRule icon={GraduationCap}>
                {rows.length > 1 ? k('drawn.teaches', { first, last, grades }) : k('drawn.teachesOne', { first, grades })}
              </SettingsRule>
              <SettingsRule icon={IdCard}>{k('drawn.called', { names })}</SettingsRule>
            </SettingsRules>
          </SettingsSection>
          <SettingsSection title={heading}>
            <ul role="list" className="m-0 list-none overflow-hidden rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] p-0">
              {drawnGradeLines(rows).map((line) => (
                <li key={line.key} className="border-t border-[rgb(var(--separator))] first:border-t-0">
                  <Link {...(canOpen && line.grades.length === 1 ? to({ grade: line.key }) : PLANNER)} className={rowClass}>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <b className="text-base leading-5.5 font-medium">{title(line)}</b>
                      {detail(line) && <small className="text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{detail(line)}</small>}
                    </span>
                    {line.students !== null && <span className="tabular-nums text-[rgb(var(--text-secondary))]">{n(line.students)}</span>}
                    <ChevronRight aria-hidden="true" className="h-4.5 w-4.5 flex-none text-[rgb(var(--text-tertiary))]" />
                  </Link>
                </li>
              ))}
            </ul>
            <SettingsFoot className="flex flex-wrap gap-x-4">
              {canAdd && (
                <Link {...to({ grade: NEW_GRADE })} className="ef-tlink mx-0! px-0!">
                  {k('addGrade')}
                </Link>
              )}
              <Link {...PLANNER} className="ef-tlink mx-0! px-0!">
                {k(canOpen ? 'drawn.planner' : 'drawn.seePlanner')}
              </Link>
            </SettingsFoot>
          </SettingsSection>
        </>
      )}
      {!canOpen && !data.isLoading && !data.isError && <ReadOnlyLine>{k('readOnly')}</ReadOnlyLine>}
    </SettingsPage>
  )
}
