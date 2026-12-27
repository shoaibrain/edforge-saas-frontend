/**
 * The Time layout's controls in the page head, in their fixed order: previous,
 * Today, next, the views, Schedule, then Add. Every role keeps the same
 * places: without Add its slot stays as empty room (calendar critique,
 * finding 20). The views control and the buttons are shared parts the page
 * passes in.
 */
import type { ReactNode } from 'react'
import { cn } from '../../../utils'
import { TimeNav } from './TimeNav'
import { TimeScheduleToggle } from './TimeScheduleToggle'
import type { TimeNavLabels, TimeView } from './time-model'

export interface TimeActionsProps {
  view: TimeView
  onPrevious: () => void
  onToday: () => void
  onNext: () => void
  /** The Day · Week · Month · Term · Year segmented control. */
  views: ReactNode
  /** Left out where Schedule is the only view, so there is nothing to switch from. */
  onSchedule?: () => void
  /** The Add button for a role that owns a kind of event. */
  add?: ReactNode
  /** Drawn invisibly where Add would be, so the controls never move. */
  addRoom?: ReactNode
  labels?: TimeNavLabels
  scheduleLabel?: string
  className?: string
}

export function TimeActions({ view, onPrevious, onToday, onNext, views, onSchedule, add, addRoom, labels, scheduleLabel, className }: TimeActionsProps) {
  return (
    <div className={cn('flex items-center gap-2', className)}>
      <TimeNav view={view} onPrevious={onPrevious} onToday={onToday} onNext={onNext} labels={labels} />
      <span aria-hidden="true" className="w-2" />
      {views}
      {onSchedule && <TimeScheduleToggle on={view === 'schedule'} onToggle={onSchedule} label={scheduleLabel} />}
      {add ?? (addRoom && <span aria-hidden="true" className="pointer-events-none invisible">{addRoom}</span>)}
    </div>
  )
}
