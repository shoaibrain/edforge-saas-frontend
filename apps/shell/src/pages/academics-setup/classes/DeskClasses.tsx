/**
 * Grades and classes on tablet and desktop (canvas DeskClasses): the setup
 * step bar, a shift key, grade cards grouped by stage with each grade's
 * shift and classroom bubbles, what to check, and the "Add a grade" tile.
 */
import { Link } from '@tanstack/react-router'
import { ArrowLeftRight, ArrowUpRight, Plus, TriangleAlert, UserRound } from 'lucide-react'
import { Button, ErrorState, InlineAlert, PageHero, cn, focusRing } from '@edforge/ui'
import { SettingsSkeleton } from '@/components/settings/SettingsShared'
import { SetupSteps } from '@/components/scheduling/SetupSteps'
import type { SetupStepState } from '@/components/scheduling/setup-steps'
import type { ClassesData } from './useClassesData'
import type { CheckItem, GradeRow, Shift } from './grades'
import { groupByStage } from './stages'
import { Bubble, NEW_CLASSROOM_HREF, newClassroomSearch, SCHOOL_DAY_HREF, SHIFT_TONE, ShiftIcon, StageIcon, classroomHref, hoursText, stageSpan, useClassesText } from './parts'

export interface ClassesViewProps {
  data: ClassesData
  state: 'loading' | 'error' | 'ready'
  caption: string
  /** May open the grade form (grade names or shifts). */
  canOpen: boolean
  /** May add a grade (`gradelevels:edit`). */
  canAdd: boolean
  /** May add a classroom (`scheduling:create`). */
  canAddClassroom: boolean
  /** May change shifts and classrooms (`scheduling:edit`). */
  canEditShift: boolean
  stepState: SetupStepState | undefined
  onOpen: (code: string) => void
  onAdd: () => void
}

const SPAN = ['', 'lg:col-span-1', 'lg:col-span-2', 'lg:col-span-3', 'lg:col-span-4', 'lg:col-span-5', 'lg:col-span-6'] as const
const COLS = ['', 'lg:grid-cols-1', 'lg:grid-cols-2', 'lg:grid-cols-3', 'lg:grid-cols-4', 'lg:grid-cols-5', 'lg:grid-cols-6'] as const
const CARD = 'flex min-h-28 flex-col gap-2 rounded-[14px] p-3'

export function DeskClasses({ data, state, caption, canOpen, canAdd, canAddClassroom, canEditShift, stepState, onOpen, onAdd }: ClassesViewProps) {
  const { t, k } = useClassesText()
  const groups = groupByStage(data.rows, (r) => r.code)
  const lastStage = groups[groups.length - 1]?.stage.id
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-3.5 px-4 pb-9 pt-4 sm:px-7">
      <SetupSteps active="classes" status={stepState ? { classes: stepState } : {}} />
      <header className="flex flex-wrap items-end justify-between gap-4">
        <PageHero variant="page" title={k('title')} description={caption || undefined} className="pb-0 md:pb-0" />
        {canAdd && state === 'ready' && (
          <Button variant="outline" className="min-h-11" onClick={onAdd}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {k('addGrade')}
          </Button>
        )}
      </header>
      {state === 'loading' ? (
        <SettingsSkeleton rows={5} />
      ) : state === 'error' ? (
        <ErrorState size="card" title={k('loadFailed')} description={k('loadFailedBody')} action={<Button variant="secondary" onClick={data.retry}>{t('common:tryAgain')}</Button>} />
      ) : data.rows.length === 0 ? (
        <NoGrades canEdit={canAdd} onAdd={onAdd} />
      ) : (
        <>
          {!canOpen && <InlineAlert variant="info">{k('readOnly')}</InlineAlert>}
          {data.gradesFromRange && <InlineAlert variant="info">{k('fromRange')}</InlineAlert>}
          <Legend shifts={data.shifts} canMove={canEditShift} />
          <div className="grid grid-flow-row-dense grid-cols-1 gap-x-2.5 gap-y-4 lg:grid-cols-6">
            {groups.map((group, i) => {
              const withAdd = canAdd && group.stage.id === lastStage
              const span = Math.min(group.items.length + (withAdd ? 1 : 0), i === 0 && data.checks.length > 0 ? 4 : 6)
              const names = group.items.map((r) => r.name)
              return [
                <section key={group.stage.id} aria-labelledby={`stage-${group.stage.id}`} className={cn('flex flex-col gap-2', SPAN[span])}>
                  <h2 id={`stage-${group.stage.id}`} className="m-0 flex items-center gap-2 text-phone-subhead font-bold text-[rgb(var(--text-primary))]">
                    <StageIcon stage={group.stage} />
                    {k(`stages.${group.stage.id}`)}
                    {group.stage.id !== 'other' && <span className="text-xs font-medium text-[rgb(var(--text-tertiary))]">{stageSpan(names, k)}</span>}
                  </h2>
                  <div className={cn('grid grid-cols-2 gap-2.5', COLS[span])}>
                    {group.items.map((row) => (
                      <GradeCard key={row.code} row={row} canEdit={canOpen} canAddClassroom={canAddClassroom} onOpen={onOpen} />
                    ))}
                    {withAdd && <AddGradeTile onAdd={onAdd} />}
                  </div>
                </section>,
                i === 0 && data.checks.length > 0 ? <ToCheck key="checks" checks={data.checks} canAddClassroom={canAddClassroom} canEditShift={canEditShift} /> : null,
              ]
            })}
          </div>
        </>
      )}
    </div>
  )
}

function Legend({ shifts, canMove }: { shifts: Shift[]; canMove: boolean }) {
  const { k, language } = useClassesText()
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[rgb(var(--text-secondary))]">
      {shifts.map((s) => (
        <span key={s.bellScheduleId ?? s.name} className="inline-flex items-center gap-1.5">
          <ShiftIcon shift={s} size={20} />
          {[s.name, hoursText(s.start, s.end, language)].filter(Boolean).join(' ')}
        </span>
      ))}
      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden="true" className="inline-flex h-5 items-center rounded-full bg-[rgb(var(--background-tertiary))] px-0.5">
          <span className="grid h-4 w-4 place-items-center rounded-full bg-[rgb(var(--background-secondary))] text-2xs font-bold shadow-[0_0_0_1px_rgb(var(--border-primary)/0.35)]">A</span>
        </span>
        {k('legend.classroom')}
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-[rgb(var(--state-warning-mark))]" />
        {k('legend.noTeacher')}
      </span>
      {shifts.length > 0 && canMove && (
        <Link to={SCHOOL_DAY_HREF} className={cn('ml-auto inline-flex min-h-11 items-center gap-1 font-semibold text-[rgb(var(--tint-ink))]', focusRing)}>
          <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
          {k('legend.move')}
        </Link>
      )}
    </div>
  )
}

function GradeCard({ row, canEdit, canAddClassroom, onOpen }: { row: GradeRow; canEdit: boolean; canAddClassroom: boolean; onOpen: (code: string) => void }) {
  const { k, n } = useClassesText()
  const name = canEdit ? (
    <button
      type="button"
      onClick={() => onOpen(row.code)}
      aria-label={k('editGrade', { name: row.name })}
      className={cn('min-h-6 rounded text-left text-phone-subhead font-bold text-[rgb(var(--text-primary))] hover:underline', focusRing)}
    >
      {row.name}
    </button>
  ) : (
    <span className="text-phone-subhead font-bold text-[rgb(var(--text-primary))]">{row.name}</span>
  )
  const head = (
    <span className="flex items-center justify-between gap-1.5">
      {name}
      {row.shift && <ShiftIcon shift={row.shift} />}
    </span>
  )
  if (row.classrooms && row.classrooms.length === 0) {
    return (
      <div className={cn(CARD, 'border-[1.5px] border-dashed border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))]')}>
        {head}
        <span className="text-xs text-[rgb(var(--text-tertiary))]">{k('noClassroomYet')}</span>
        {canAddClassroom && (
          <Link
            to={NEW_CLASSROOM_HREF}
            search={newClassroomSearch(row.code) as never}
            className={cn('mt-auto inline-flex min-h-11 items-center gap-1 self-start rounded-lg border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] px-2.5 text-phone-footnote font-semibold text-[rgb(var(--text-primary))]', focusRing)}
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {k('addFirstClass')}
          </Link>
        )}
      </div>
    )
  }
  return (
    <div className={cn(CARD, 'bg-[rgb(var(--background-secondary))] shadow-sm ring-1 ring-[rgb(var(--border-primary)/0.22)]')}>
      {head}
      {row.students !== null && (
        <span className="inline-flex items-center gap-1 text-xs text-[rgb(var(--text-tertiary))]">
          <UserRound className="h-3 w-3" aria-hidden="true" />
          {k('studentsCount', { count: row.students, n: n(row.students) })}
        </span>
      )}
      {row.classrooms && (
        <span className="mt-auto flex flex-wrap gap-1.25">
          {row.classrooms.map((c) => (
            <Bubble key={c.sectionId} classroom={c} />
          ))}
          {canAddClassroom && (
            <Link
              to={NEW_CLASSROOM_HREF}
              search={newClassroomSearch(row.code) as never}
              aria-label={k('addClassTo', { name: row.name })}
              className={cn('grid h-7 w-7 place-items-center rounded-full border-[1.5px] border-dashed border-[rgb(var(--border-primary))] text-[rgb(var(--text-tertiary))]', focusRing)}
            >
              <Plus className="h-3.25 w-3.25" aria-hidden="true" />
            </Link>
          )}
        </span>
      )}
    </div>
  )
}

function AddGradeTile({ onAdd }: { onAdd: () => void }) {
  const { k } = useClassesText()
  return (
    <button
      type="button"
      onClick={onAdd}
      aria-label={k('addGradeTileLabel')}
      className={cn(
        CARD,
        'items-start justify-center border-[1.5px] border-dashed border-[rgb(var(--crayon-teal)/0.5)] bg-[rgb(var(--crayon-teal-soft)/0.45)] text-left',
        focusRing,
      )}
    >
      <span className="inline-flex h-7.5 items-center gap-1.5 rounded-[9px] bg-[rgb(var(--crayon-teal-soft))] px-2.5 text-phone-footnote font-semibold text-[rgb(var(--crayon-teal-ink))]">
        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
        {k('addGrade')}
        <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
      </span>
      <span className="text-2xs leading-3.5 text-[rgb(var(--text-tertiary))]">
        {k('addGradeNote')} <b className="font-semibold text-[rgb(var(--text-secondary))]">{k('addGradeNoteForm')}</b>
        {k('addGradeNoteRest')}
      </span>
    </button>
  )
}

export function checkText(check: CheckItem, k: (key: string, v?: Record<string, unknown>) => string) {
  return check.kind === 'noTeacher'
    ? { title: k('checks.noTeacher', { name: check.classroom.name || check.classroom.short }), body: k('checks.noTeacherBody'), action: k('checks.assign') }
    : { title: k('checks.noClassroom', { name: check.gradeName }), body: k('checks.noClassroomBody'), action: k('checks.add') }
}

export const checkHref = (check: CheckItem) => (check.kind === 'noTeacher' ? `${classroomHref(check.classroom.sectionId)}/edit` : NEW_CLASSROOM_HREF)

export const checkSearch = (check: CheckItem) => (check.kind === 'noClassroom' ? ({ grade: check.code } as never) : undefined)

/** Whether the viewer may do what the check asks: assign a teacher, or add the grade's first class. */
export const canActOnCheck = (check: CheckItem, access: { canAddClassroom: boolean; canEditShift: boolean }) =>
  check.kind === 'noTeacher' ? access.canEditShift : access.canAddClassroom

function ToCheck({ checks, canAddClassroom, canEditShift }: { checks: CheckItem[]; canAddClassroom: boolean; canEditShift: boolean }) {
  const { k, n } = useClassesText()
  return (
    <aside aria-labelledby="classes-to-check" className="flex flex-col gap-2 lg:col-span-2">
      <h2 id="classes-to-check" className="m-0 flex items-center gap-2 text-phone-subhead font-bold text-[rgb(var(--text-primary))]">
        <span aria-hidden="true" className={cn('grid h-6.5 w-6.5 place-items-center rounded-lg', SHIFT_TONE.early)}>
          <TriangleAlert className="h-3.75 w-3.75" />
        </span>
        {k('toCheck', { count: checks.length, n: n(checks.length) })}
      </h2>
      <ul className="m-0 flex flex-1 list-none flex-col divide-y divide-[rgb(var(--border-secondary))] rounded-[14px] bg-[rgb(var(--background-secondary))] p-0 shadow-[0_0_0_1px_rgb(var(--border-primary)/0.22)]">
        {checks.map((check) => {
          const text = checkText(check, k)
          const actionable = canActOnCheck(check, { canAddClassroom, canEditShift })
          const content = (
            <>
              <span
                aria-hidden="true"
                className={cn('h-2.5 w-2.5 flex-none rounded-full', check.kind === 'noTeacher' ? 'bg-[rgb(var(--state-warning-mark))]' : 'bg-[rgb(var(--state-neutral-mark))]')}
              />
              <span className="flex-1 text-phone-footnote leading-4.25 text-[rgb(var(--text-primary))]">
                <b>{text.title}</b>
                <span className="block text-[rgb(var(--text-tertiary))]">{text.body}</span>
              </span>
              {actionable && <span className="text-phone-footnote font-semibold text-[rgb(var(--tint-ink))]">{text.action}</span>}
            </>
          )
          return (
            <li key={check.kind === 'noTeacher' ? check.classroom.sectionId : check.code}>
              {actionable ? (
                <Link to={checkHref(check)} search={checkSearch(check)} className={cn('flex min-h-11 items-center gap-2.5 px-3.5 py-3', focusRing)}>
                  {content}
                </Link>
              ) : (
                <div className="flex min-h-11 items-center gap-2.5 px-3.5 py-3">{content}</div>
              )}
            </li>
          )
        })}
      </ul>
    </aside>
  )
}

function NoGrades({ canEdit, onAdd }: { canEdit: boolean; onAdd: () => void }) {
  const { k } = useClassesText()
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl bg-[rgb(var(--background-secondary))] px-6 py-14 text-center">
      <h2 className="m-0 text-lg font-semibold text-[rgb(var(--text-primary))]">{k('empty.title')}</h2>
      <p className="m-0 max-w-md text-sm text-[rgb(var(--text-secondary))]">{k('empty.body')}</p>
      {canEdit && (
        <Button className="min-h-11" onClick={onAdd}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          {k('addGrade')}
        </Button>
      )}
    </div>
  )
}
