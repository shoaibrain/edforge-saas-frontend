/**
 * The next 60 days on one line: today marked, each paper that runs out pinned
 * on its day, and one that has run out sitting just behind today.
 */
import type { ReactNode } from 'react'
import { useApiImage, rowPhotoPath } from '@edforge/api-client/photos'
import { Avatar, Preview, cn } from '@edforge/ui'
import { onRunway } from '../../lib/people/school-papers'

export interface Pin {
  id: string
  days: number
  /** What the pin names for a screen reader. */
  name: string
  face: ReactNode
}

export interface Tick {
  days: number
  label: string
}

const TICK = 'absolute top-21 -translate-x-1/2 whitespace-nowrap pt-1.5 text-xs leading-4 text-text-secondary before:absolute before:-top-1.5 before:left-1/2 before:h-2 before:w-px before:bg-[rgb(var(--border-primary))]'

export function Runway({ pins, ticks, label, className }: { pins: readonly Pin[]; ticks: readonly Tick[]; label: string; className?: string }) {
  return (
    <div role="img" aria-label={label} className={cn('bg-background-secondary px-5.5 pb-1.5 pt-2', className)}>
      <div className="relative h-28">
        <span className="absolute left-0 top-17.5 h-2.75 rounded-[3px] bg-[rgb(var(--state-danger-bg)/0.7)]" style={{ width: `${onRunway(0)}%` }} />
        <span className="absolute inset-x-0 top-18.5 h-0.75 rounded-[2px] bg-[rgb(var(--track))]" />
        {pins.map((pin, i) => {
          const past = pin.days < 0
          const stem = past ? 'bg-[rgb(var(--state-danger-fg))] after:bg-[rgb(var(--state-danger-fg))]' : 'bg-text-primary after:bg-text-primary'
          return (
            <span key={pin.id} data-clarity-mask="true" className={cn('absolute block w-0', i % 2 ? 'top-1.5' : 'top-6.5')} style={{ left: `${onRunway(pin.days)}%` }}>
              <span className="absolute -left-3.5 top-0 grid size-7 justify-center motion-safe:animate-[details-in_var(--duration-slow,0.4s)_var(--ease-out,ease-out)_both]">{pin.face}</span>
              <i className={cn("absolute -left-[0.75px] top-7.5 w-[1.5px] after:absolute after:-bottom-1 after:-left-[3.25px] after:size-2 after:rounded-full after:content-['']", i % 2 ? 'h-9.5' : 'h-4.5', stem)} />
              <span className="sr-only">{pin.name}</span>
            </span>
          )
        })}
        <span className="absolute bottom-7.5 top-2 w-0 before:absolute before:-left-px before:bottom-0 before:top-0 before:w-0.5 before:rounded-[1px] before:bg-[rgb(var(--state-danger-mark))] before:content-['']" style={{ left: `${onRunway(0)}%` }} />
        {ticks.map((tick, i) => (
          <span key={tick.days} className={cn(TICK, "before:content-['']")} style={{ left: `${onRunway(tick.days)}%` }}>
            <b className={i === 0 ? 'font-semibold text-text-primary' : 'font-medium'}>{tick.label}</b>
          </span>
        ))}
      </div>
    </div>
  )
}

export function StaffFace({ name, photoUrl }: { name: string; photoUrl?: string }) {
  const photo = useApiImage(rowPhotoPath(photoUrl))
  return <Avatar name={name} photoUrl={photo ?? undefined} decorative className="size-7 text-2xs shadow-[0_0_0_2px_rgb(var(--background-secondary))]" />
}

export function PaperFace({ kind }: { kind: string }) {
  return <Preview kind={kind} face={{ is: 'ready', pages: [] }} size={{ w: 24 }} />
}
