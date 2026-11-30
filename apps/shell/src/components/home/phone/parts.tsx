/** Building blocks shared by the four phone Today homes (HIG spec §10.2). */
import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { OfflineBanner, Pressable } from '@edforge/ui'
import { cn } from '../../../lib/utils'
import { useGo } from './hooks'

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

/** The brand card while its first read is on the way: the same size, no numbers. */
export function TodayCardSkeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="h-44 animate-pulse rounded-3xl bg-[rgb(var(--background-tertiary))]" />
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

export function GlanceGrid({ children }: { children: ReactNode }) {
  return <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0">{children}</ul>
}

/** One figure on the "At a glance" grid. `attention` is amber, for money owed. */
export function GlanceTile({
  icon: Icon,
  label,
  value,
  href,
  attention = false,
}: {
  icon: LucideIcon
  label: string
  value: string
  href: string
  attention?: boolean
}) {
  const go = useGo()
  return (
    <li className="flex">
      <Pressable
        href={href}
        onPress={go(href)}
        className="flex min-h-28 w-full flex-col gap-1.5 rounded-xl bg-[rgb(var(--background-secondary))] p-3.5 text-[rgb(var(--text-primary))]"
      >
        <span
          aria-hidden="true"
          className={cn(
            'grid h-8 w-8 place-items-center rounded-lg',
            attention
              ? 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]'
              : 'bg-[rgb(var(--tint)/0.12)] text-[rgb(var(--tint-ink))]',
          )}
        >
          <Icon className="h-4.5 w-4.5" />
        </span>
        <span className="text-sm leading-snug text-[rgb(var(--text-secondary))]">{label}</span>
        <span className="text-xl font-bold leading-tight tabular-nums">{value}</span>
      </Pressable>
    </li>
  )
}
