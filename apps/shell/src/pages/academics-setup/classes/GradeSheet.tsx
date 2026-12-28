/**
 * The grade form on phones (canvas PhoneGradeSheet): a sheet over Grades and
 * classes with the grade's name, how reports name it, its shift and its
 * classrooms this year; Save pinned at the bottom.
 */
import { Link } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { Button, GroupedList, OptionCardGroup, Sheet, cn, focusRing } from '@edforge/ui'
import type { ClassesData } from './useClassesData'
import type { GradeDraft } from './useGradeDraft'
import { ShiftChoice } from './ShiftChoice'
import { NEW_CLASSROOM_HREF, SaveError, classroomHref, hoursText, useClassesText } from './parts'

const ROW = 'flex min-h-11 items-center justify-between gap-3 px-4 py-2.5 text-phone-body text-[rgb(var(--text-primary))]'
const DIVIDE = 'divide-y divide-[rgb(var(--separator))] overflow-hidden rounded-xl bg-[rgb(var(--background-secondary))]'

export function GradeSheet({ data, draft, yearName, canAddClassroom, onClose }: { data: ClassesData; draft: GradeDraft; yearName: string; canAddClassroom: boolean; onClose: () => void }) {
  const { k, n, language } = useClassesText()
  const nameError = draft.shownProblems.includes('nameTaken') ? k('form.nameTaken') : draft.shownProblems.includes('nameLong') ? k('form.nameLong') : null
  const rooms = draft.row?.classrooms
  const fallback = data.shiftOptions.find((o) => o.isDefault)
  const shift = draft.shift
  return (
    <Sheet
      open
      onClose={onClose}
      closeDisabled={draft.save.isPending}
      height="full"
      title={draft.adding ? k('form.addTitle') : draft.shownName}
      closeLabel={k('form.cancel')}
      footer={
        <Button type="button" className="min-h-11 w-full" isLoading={draft.save.isPending} onClick={() => draft.submit()}>
          {draft.adding ? k('form.add') : k('form.save')}
        </Button>
      }
    >
      <div className="flex flex-col gap-5">
        <SaveError error={draft.save.error} onConfirmOverlap={() => draft.submit(true)} />

        {draft.adding && (
          <div className="flex flex-col gap-2">
            <OptionCardGroup
              label={k('form.pickGrade')}
              options={draft.addable.map((code) => ({ value: code, title: data.nameOf(code), hint: code }))}
              value={draft.picked || undefined}
              onChange={draft.pick}
              invalid={draft.shownProblems.includes('pickGrade')}
              accent="teal"
              className="grid-cols-2"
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
          <GroupedList header={k('sheet.grade')}>
            <div className={DIVIDE}>
              <label className={ROW}>
                <span className="flex-none">{k('sheet.name')}</span>
                <input
                  value={draft.canEditGrades ? draft.name : draft.shownName}
                  readOnly={!draft.canEditGrades}
                  maxLength={60}
                  aria-invalid={!!nameError || undefined}
                  onChange={(e) => draft.setName(e.target.value)}
                  className="min-w-0 flex-1 bg-transparent text-right text-phone-body text-[rgb(var(--text-primary))] outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]"
                />
              </label>
              {draft.reported && (
                <div className={ROW}>
                  <span>{k('form.reportedAs')}</span>
                  <span className="text-right text-[rgb(var(--text-secondary))]">{draft.reported.name}</span>
                </div>
              )}
            </div>
            {nameError && (
              <p role="alert" className="m-0 px-4 pt-1.5 text-sm text-[rgb(var(--state-danger-fg))]">
                {nameError}
              </p>
            )}
          </GroupedList>
        )}

        <section aria-label={k('form.shiftStep')} className="flex flex-col gap-2">
          <ShiftChoice data={data} draft={draft} />
          {shift && fallback && !shift.isDefault && (
            <p className="m-0 px-1 text-phone-footnote text-[rgb(var(--text-secondary))]">
              {k('sheet.shiftRuns', { name: shift.name, hours: hoursText(shift.start, shift.end, language), fallback: fallback.name })}
            </p>
          )}
        </section>

        {!draft.adding && (
          <GroupedList header={yearName ? k('form.classesStep', { year: yearName }) : k('form.classesStepNoYear')} footer={k('form.classesHelp')}>
            <div className={DIVIDE}>
              {(rooms ?? []).map((c) => (
                <Link key={c.sectionId} to={classroomHref(c.sectionId)} className={cn(ROW, focusRing)}>
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate">{c.name || c.short}</span>
                    <span className="text-phone-footnote text-[rgb(var(--text-secondary))]">
                      {c.teacherName ? k('sheet.teacher', { name: c.teacherName }) : c.hasTeacher ? '' : k('sheet.noTeacher')}
                    </span>
                  </span>
                  <span className="tabular-nums text-[rgb(var(--text-secondary))]">{n(c.students)}</span>
                </Link>
              ))}
              {canAddClassroom && (
                <Link to={NEW_CLASSROOM_HREF} className={cn(ROW, 'justify-start gap-2 font-semibold text-[rgb(var(--tint-ink))]', focusRing)}>
                  <Plus className="h-4.5 w-4.5" aria-hidden="true" />
                  {k('form.addClassroom')}
                </Link>
              )}
            </div>
          </GroupedList>
        )}
        {draft.adding && <p className="m-0 px-1 text-phone-footnote text-[rgb(var(--text-secondary))]">{k('form.classesAfter')}</p>}
      </div>
    </Sheet>
  )
}
