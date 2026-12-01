/** Building blocks shared by the four phone Today homes (HIG spec §10.2). */
import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { OfflineBanner } from '@edforge/ui'
import { cn } from '../../../lib/utils'

export function TodayPage({ children }: { children: ReactNode }) {
  return (
    <div data-page="phone-today" className="flex flex-col gap-6 pb-6">
      <OfflineBanner />
      <div className="flex flex-col gap-6 px-4">{children}</div>
    </div>
  )
}

/** A titled block: "Your classes", "At a glance". */
export function TodaySection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="m-0 px-1 text-xl font-bold leading-tight text-[rgb(var(--text-primary))]">{title}</h2>
      {children}
    </section>
  )
}

/** The moment card while its first read is on the way: the card's own shape, no numbers (TD-05). */
export function TodayCardSkeleton({ label }: { label: string }) {
  const bar = 'rounded-md bg-[rgb(var(--track))]'
  return (
    <div
      role="status"
      aria-label={label}
      className="flex animate-pulse flex-col gap-3 rounded-[22px] bg-[rgb(var(--area-academics-soft))] p-4 phone-landscape:max-h-[50dvh]"
    >
      <div className="flex items-center gap-2">
        <span className="h-7 w-7 rounded-lg bg-[rgb(var(--track))]" />
        <span className={cn(bar, 'h-4 w-32')} />
      </div>
      <div className="flex items-center gap-4">
        <span className="h-22 w-22 flex-none rounded-full border-8 border-[rgb(var(--track))] phone-landscape:hidden" />
        <div className="flex flex-1 flex-col gap-2">
          <span className={cn(bar, 'h-7 w-4/5')} />
          <span className={cn(bar, 'h-4 w-3/5')} />
        </div>
      </div>
      <span className="h-12 rounded-[14px] bg-[rgb(var(--track))] phone-landscape:h-11" />
    </div>
  )
}

/** The neutral 40px tile in front of a row that names a thing, not a person. */
export function RowIcon({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <span
      aria-hidden="true"
      className="grid h-10 w-10 place-items-center rounded-full bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]"
    >
      <Icon className="h-5 w-5" />
    </span>
  )
}
