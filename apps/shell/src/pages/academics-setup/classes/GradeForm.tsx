/**
 * The grade form on tablet and desktop (canvas DeskGradeForm): the school's
 * own name for the grade beside how reports name it (read only), its shift,
 * and its classrooms this year with "Add a classroom", which opens the
 * Classrooms form. A new grade picks its code first.
 */
import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowLeft, ArrowUpRight, Blocks, Check, Plus, Sun, Sunrise, Users } from 'lucide-react'
import {
  Button,
  CheckList,
  FormStep,
  GuidedFormLayout,
  LockedValue,
  OptionCardGroup,
  StatusBadge,
  SummaryRail,
  SummaryRecord,
  type CheckItem,
} from '@edforge/ui'
import { Input } from '@edforge/ui/forms'
import { cn, focusRing } from '@edforge/ui'
import type { ClassesData } from './useClassesData'
import type { GradeDraft } from './useGradeDraft'
import { ShiftChoice, useShiftCards } from './ShiftChoice'
import { NEW_CLASSROOM_HREF, newClassroomSearch, SHIFT_TONE, SaveError, classroomHref, hoursText, useClassesText } from './parts'

export interface GradeFormProps {
  data: ClassesData
  draft: GradeDraft
  yearName: string
  canAddClassroom: boolean
  onCancel: () => void
}

export function GradeForm({ data, draft, yearName, canAddClassroom, onCancel }: GradeFormProps) {
  const { k } = useClassesText()
  const title = draft.adding ? k('form.addTitle') : k('form.editTitle')
  const stateLabels = { done: k('form.stepDone'), error: k('form.stepError') }
  const nameError = draft.shownProblems.includes('nameTaken') ? k('form.nameTaken') : draft.shownProblems.includes('nameLong') ? k('form.nameLong') : null

  return (
    <div className="mx-auto w-full max-w-6xl px-6 py-6">
      <button
        type="button"
        onClick={onCancel}
        className={cn('inline-flex min-h-11 items-center gap-1.5 rounded-md text-sm text-[rgb(var(--text-secondary))] hover:text-[rgb(var(--text-primary))]', focusRing)}
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {k('title')}
      </button>
      <h1 className="mt-2 flex flex-wrap items-center gap-3 text-3xl font-semibold tracking-tight text-[rgb(var(--text-primary))]">
        {title}
        {yearName && <StatusBadge tone="neutral">{yearName}</StatusBadge>}
      </h1>
      <p className="mt-1 max-w-3xl text-sm text-[rgb(var(--text-secondary))]">{draft.adding ? k('form.addLede') : k('form.editLede')}</p>

      <form
        noValidate
        className="mt-6"
        aria-label={title}
        onSubmit={(e) => {
          e.preventDefault()
          draft.submit()
        }}
      >
        <GuidedFormLayout rail={<Rail data={data} draft={draft} yearName={yearName} canAddClassroom={canAddClassroom} onCancel={onCancel} />}>
          <SaveError error={draft.save.error} onConfirmOverlap={() => draft.submit(true)} />

          <FormStep
            number={1}
            title={draft.adding ? k('form.gradeStep') : k('form.nameStep')}
            description={k('form.nameHelp')}
            state={nameError || (draft.adding && draft.shownProblems.includes('pickGrade')) ? 'error' : 'idle'}
            stateLabels={stateLabels}
          >
            {draft.adding && (
              <div className="flex flex-col gap-2">
                <OptionCardGroup
                  id="grade-code"
                  label={k('form.pickGrade')}
                  options={draft.addable.map((code) => ({ value: code, title: data.nameOf(code), hint: code }))}
                  value={draft.picked || undefined}
                  onChange={draft.pick}
                  invalid={draft.shownProblems.includes('pickGrade')}
                  accent="teal"
                  className="grid-cols-2 lg:grid-cols-4"
                />
                {draft.addable.length === 0 && <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{k('form.noneToAdd')}</p>}
                {draft.shownProblems.includes('pickGrade') && (
                  <p role="alert" className="m-0 text-sm text-[rgb(var(--state-danger-fg))]">
                    {k('form.pickGradeError')}
                  </p>
                )}
              </div>
            )}
            {draft.code && (
              <div className="grid gap-3 md:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="grade-name" className="text-sm font-medium text-[rgb(var(--text-primary))]">
                    {k('form.name')}
                  </label>
                  {draft.canEditGrades ? (
                    <Input
                      id="grade-name"
                      value={draft.name}
                      maxLength={60}
                      invalid={!!nameError}
                      aria-describedby="grade-name-help"
                      onChange={(e) => draft.setName(e.target.value)}
                      className="min-h-11 text-base"
                    />
                  ) : (
                    <LockedValue id="grade-name" label={k('form.name')} value={draft.shownName} reason={k('form.nameLocked')} />
                  )}
                  <span id="grade-name-help" className="text-xs text-[rgb(var(--text-tertiary))]">
                    {k('form.nameUsed')}
                  </span>
                  {nameError && (
                    <p role="alert" className="m-0 text-sm text-[rgb(var(--state-danger-fg))]">
                      {nameError}
                    </p>
                  )}
                </div>
                {draft.reported && <LockedValue label={k('form.reportedAs')} value={draft.reported.name} reason={k('form.reportedHelp')} />}
              </div>
            )}
          </FormStep>

          <FormStep number={2} title={k('form.shiftStep')} description={k('form.shiftHelp')} stateLabels={stateLabels}>
            <ShiftChoice data={data} draft={draft} />
          </FormStep>

          <FormStep
            number={3}
            title={yearName ? k('form.classesStep', { year: yearName }) : k('form.classesStepNoYear')}
            description={k('form.classesHelp')}
            stateLabels={stateLabels}
          >
            <ClassroomTable draft={draft} />
            {canAddClassroom && (
              <div className="flex flex-wrap items-center gap-3 border-t border-[rgb(var(--border-secondary))] pt-3">
                <Link
                  to={NEW_CLASSROOM_HREF}
                  search={newClassroomSearch(draft.code) as never}
                  aria-label={k('form.addClassroomLabel', { name: draft.shownName || k('form.thisGrade') })}
                  className={cn(
                    'inline-flex min-h-11 items-center gap-1.5 rounded-[10px] bg-[rgb(var(--crayon-teal-soft))] px-3 text-sm font-semibold text-[rgb(var(--crayon-teal-ink))]',
                    focusRing,
                  )}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  {k('form.addClassroom')}
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
                <span className="text-xs leading-4 text-[rgb(var(--text-tertiary))]">
                  {k('form.addClassroomNote')} <b className="font-semibold text-[rgb(var(--text-secondary))]">{k('form.addClassroomWhere')}</b>
                </span>
              </div>
            )}
            {!draft.row && draft.adding && <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{k('form.classesAfter')}</p>}
          </FormStep>
        </GuidedFormLayout>
      </form>
    </div>
  )
}

function ClassroomTable({ draft }: { draft: GradeDraft }) {
  const { k, n } = useClassesText()
  const rooms = draft.row?.classrooms
  if (!rooms || rooms.length === 0) {
    return draft.adding ? null : <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{rooms ? k('form.noClassrooms') : k('form.classroomsUnknown')}</p>
  }
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="text-left text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">
          <th scope="col" className="pb-2 font-semibold">{k('form.col.classroom')}</th>
          <th scope="col" className="pb-2 font-semibold">{k('form.col.teacher')}</th>
          <th scope="col" className="pb-2 text-right font-semibold">{k('form.col.students')}</th>
        </tr>
      </thead>
      <tbody>
        {rooms.map((c) => (
          <tr key={c.sectionId} className="border-t border-[rgb(var(--border-secondary))]">
            <td className="py-2.5 font-semibold text-[rgb(var(--text-primary))]">
              <Link to={classroomHref(c.sectionId)} className={cn('rounded', focusRing)}>
                {c.name || c.short}
              </Link>
            </td>
            <td className={cn('py-2.5', c.teacherName ? 'text-[rgb(var(--text-primary))]' : 'text-[rgb(var(--text-tertiary))]')}>
              {c.teacherName ?? (c.hasTeacher ? '—' : k('form.noTeacher'))}
            </td>
            <td className="py-2.5 text-right tabular-nums text-[rgb(var(--text-secondary))]">{n(c.students)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function IconRow({ icon, tone, children }: { icon: ReactNode; tone: string; children: ReactNode }) {
  return (
    <span className="flex items-center gap-2.5 text-sm text-[rgb(var(--text-primary))]">
      <span aria-hidden="true" className={cn('grid h-7 w-7 flex-none place-items-center rounded-lg', tone)}>
        {icon}
      </span>
      {children}
    </span>
  )
}

function Rail({ data, draft, yearName, onCancel }: GradeFormProps) {
  const { k, n, language } = useClassesText()
  const cards = useShiftCards(data)
  const shift = draft.shift
  const rooms = draft.row?.classrooms ?? null
  const students = draft.row?.students ?? null
  const checks: CheckItem[] = [
    ...(draft.code ? [{ id: 'name', status: draft.problems.includes('nameTaken') ? ('error' as const) : ('ok' as const), label: draft.problems.includes('nameTaken') ? k('form.nameTaken') : k('rail.nameUnique') }] : []),
    ...(rooms ?? []).filter((c) => !c.hasTeacher).map((c) => ({ id: `t-${c.sectionId}`, status: 'warn' as const, label: k('checks.noTeacher', { name: c.name || c.short }) })),
    ...(rooms && rooms.length === 0 ? [{ id: 'rooms', status: 'warn' as const, label: k('rail.noClassroom') }] : []),
    ...(draft.adding ? [{ id: 'after', status: 'pending' as const, label: k('form.classesAfter') }] : []),
  ]
  const statusLabels = { ok: k('rail.status.ok'), warn: k('rail.status.warn'), error: k('rail.status.error'), pending: k('rail.status.pending') }
  const early = shift ? cards.early.has(shift.bellScheduleId) : false
  return (
    <SummaryRail
      label={k('rail.label')}
      hero={
        <span
          aria-hidden="true"
          className="grid h-15 w-15 flex-none place-items-center rounded-2xl bg-[linear-gradient(135deg,rgb(var(--crayon-red)),rgb(var(--crayon-red-ink)))] text-[rgb(var(--text-inverted))] shadow-[0_6px_16px_rgb(var(--crayon-red)/0.35)]"
        >
          <Blocks className="h-8 w-8" strokeWidth={2} />
        </span>
      }
      eyebrow={k('rail.eyebrow')}
      title={draft.shownName || k('rail.untitled')}
      preview={
        <>
          <span className="flex flex-wrap gap-1.5">
            {draft.code && <StatusBadge tone="neutral">{draft.code}</StatusBadge>}
            {shift && <StatusBadge tone="neutral">{shift.name}</StatusBadge>}
          </span>
          {shift && (
            <IconRow icon={early ? <Sunrise className="h-4 w-4" /> : <Sun className="h-4 w-4" />} tone={early ? SHIFT_TONE.early : SHIFT_TONE.day}>
              {[shift.name, hoursText(shift.start, shift.end, language)].filter(Boolean).join(', ')}
            </IconRow>
          )}
          {rooms && (
            <IconRow icon={<Users className="h-4 w-4" />} tone="bg-[rgb(var(--state-success-bg))] text-[rgb(var(--state-success-fg))]">
              {k('rail.classes', { count: rooms.length, n: n(rooms.length), students: k('studentsCount', { count: students ?? 0, n: n(students ?? 0) }) })}
            </IconRow>
          )}
        </>
      }
      checksTitle={k('rail.checksTitle')}
      checks={<CheckList label={k('rail.checksTitle')} items={checks} statusLabels={statusLabels} />}
      recordTitle={k('rail.record')}
      record={
        <SummaryRecord
          rows={[
            { term: 'GradeLevel', value: draft.reported?.code ?? (draft.code || '—') },
            { term: 'Section', value: rooms ? (yearName ? k('rail.sections', { n: n(rooms.length), year: yearName }) : n(rooms.length)) : '—' },
            { term: 'BellSchedule', value: shift?.name ?? '—' },
          ]}
        />
      }
      actions={
        <>
          <Button type="submit" className="min-h-11" isLoading={draft.save.isPending}>
            <Check className="h-4.5 w-4.5" strokeWidth={2.6} aria-hidden="true" />
            {draft.adding ? k('form.add') : k('form.save')}
          </Button>
          <Button type="button" variant="outline" className="min-h-11" onClick={onCancel} disabled={draft.save.isPending}>
            {k('form.cancel')}
          </Button>
        </>
      }
    />
  )
}
