/**
 * A shift on phones (canvas PhoneShift): its hours and days, its grades and
 * its periods, with "Edit shift" as the dock's action. Editing (and a new
 * shift) shows the form's steps, with Save on the dock.
 */
import { useState, type ReactNode } from 'react'
import { Check, PencilLine, Plus, Snowflake, Trash2 } from 'lucide-react'
import { GroupedList, ListRow, MobilePageFrame, StatusBadge, checkFit, cn, focusRing, isBreak, type MobilePageBack } from '@edforge/ui'
import type { BellScheduleResponseDto } from '@edforge/types/scheduling'
import { isGraded } from './shift-draft'
import { ShiftSaveError, ShiftSteps, type StepsProps } from './shift-parts'

export interface PhoneShiftProps {
  steps: StepsProps
  bell: BellScheduleResponseDto | null
  back: MobilePageBack
  onCancel: () => void
  sheet: ReactNode
  onDelete?: () => void
  onSuccessor?: () => void
  /** The shift a new one gives new timings to. */
  templateName?: string
  deleting?: boolean
}

export function PhoneShift({ steps, bell, back, onCancel, sheet, onDelete, onSuccessor, templateName, deleting }: PhoneShiftProps) {
  const { form, text, nameOf } = steps
  const { f, time, hours } = text
  const [editing, setEditing] = useState(!bell)
  const { draft } = form

  if (editing) {
    return (
      <MobilePageFrame
        chrome="pushed"
        titleDisplay="hidden"
        title={bell ? f('editTitle', { name: bell.bellScheduleName }) : templateName ? f('successor.title', { name: templateName }) : f('newTitle')}
        back={{ label: f('cancel'), chevron: false, onPress: bell ? () => setEditing(false) : onCancel }}
        primaryAction={{ label: bell ? f('save') : f('add'), icon: Check, onPress: () => void form.submit(), enabled: !form.saving }}
      >
        <div className="flex flex-col gap-3">
          <ShiftSaveError form={form} text={text} />
          <ShiftSteps {...steps} />
        </div>
        {sheet}
      </MobilePageFrame>
    )
  }

  const fit = checkFit(draft.blocks)
  const graded = isGraded(draft)
  const span = graded && draft.startTime && draft.endTime ? hours(draft.startTime, draft.endTime) : draft.blocks.length ? hours(fit.start, fit.end) : ''
  const edit = (kind?: 'period' | 'break') => {
    if (kind) form.add(kind)
    setEditing(true)
  }
  let number = 0
  return (
    <MobilePageFrame
      chrome="pushed"
      title={draft.name}
      titleDisplay="hidden"
      subtitle={[span, text.days(draft.days)].filter(Boolean).join(' · ')}
      back={back}
      primaryAction={{ label: f('phone.edit'), icon: PencilLine, onPress: () => edit() }}
    >
      <div className="flex flex-col gap-2">
        <GroupedList header={f('gradesStep')}>
          <li className="flex flex-wrap gap-2 px-4 py-3">
            {draft.gradeLevels.length ? (
              draft.gradeLevels.map((code) => (
                <StatusBadge key={code} tone="neutral" size="md">
                  {nameOf(code)}
                </StatusBadge>
              ))
            ) : (
              <span className="text-sm text-[rgb(var(--text-secondary))]">{f('rail.wholeSchool')}</span>
            )}
          </li>
        </GroupedList>
        <GroupedList header={f('periodsStep')} footer={f('phone.footer')}>
          {draft.blocks.map((b) => {
            const brk = isBreak(b)
            if (!brk) number += 1
            return (
              <li key={b.id} className={cn('flex min-h-12 items-center gap-3 border-t border-[rgb(var(--separator))] px-4 py-2.5 first:border-t-0', brk && 'bg-[rgb(var(--background-tertiary)/0.5)]')}>
                <span className="w-6.5 text-phone-subhead font-semibold text-[rgb(var(--text-secondary))]">{brk ? '' : text.n(number)}</span>
                <span className={cn('min-w-0 flex-1 text-base', brk ? 'text-[rgb(var(--text-secondary))]' : 'text-[rgb(var(--text-primary))]')}>{b.name}</span>
                <span className="whitespace-nowrap text-phone-subhead tabular-nums text-[rgb(var(--text-secondary))]">
                  {time(b.startTime)} – {time(b.endTime)}
                </span>
              </li>
            )
          })}
          <li className="flex gap-5 border-t border-[rgb(var(--separator))] px-4 py-1 first:border-t-0">
            {(['period', 'break'] as const).map((kind) => (
              <button
                key={kind}
                type="button"
                onClick={() => edit(kind)}
                aria-label={text.t(kind === 'period' ? 'bell.addPeriod' : 'bell.addBreak')}
                className={cn('inline-flex min-h-11 items-center gap-1.5 text-base font-medium text-[rgb(var(--tint))]', focusRing)}
              >
                <Plus className="h-4.5 w-4.5" aria-hidden="true" />
                {text.t(kind === 'period' ? 'bell.period' : 'bell.break')}
              </button>
            ))}
          </li>
        </GroupedList>
        {onSuccessor && (
          <GroupedList footer={f('successor.help')}>
            <ListRow title={f('successor.action')} icon={Snowflake} onPress={onSuccessor} />
          </GroupedList>
        )}
        {onDelete && (
          <GroupedList>
            <ListRow title={f('delete.action')} icon={Trash2} destructive disabled={deleting} onPress={onDelete} />
          </GroupedList>
        )}
      </div>
    </MobilePageFrame>
  )
}
