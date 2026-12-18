/**
 * The profile's grouped facts (kit `.ef-group`): a small label over its value,
 * an optional link at the end, and a foot line under the card. A confidential
 * group's foot is the lock line naming who sees it (D-19).
 */
import type { ReactNode } from 'react'
import { Lock } from 'lucide-react'
import { GroupedList, cn, focusRing } from '@edforge/ui'

export interface Fact {
  label: ReactNode
  value: ReactNode
  /** "Email", "Call": a link to act on the value. */
  link?: { label: string; href: string }
}

export function FactGroup({ header, facts, footer, className }: { header: ReactNode; facts: readonly Fact[]; footer?: ReactNode; className?: string }) {
  return (
    <GroupedList header={header} footer={footer} className={className}>
      {facts.map((f, i) => (
        <li key={i} className="flex min-h-13 items-center gap-3 px-4 py-2.5">
          <span className="min-w-0 flex-1">
            <span className="block text-sm text-[rgb(var(--text-secondary))]">{f.label}</span>
            <span className="block break-words text-base text-[rgb(var(--text-primary))]">{f.value}</span>
          </span>
          {f.link && (
            <a href={f.link.href} className={cn('flex-none rounded text-sm font-semibold text-[rgb(var(--tint-ink))] no-underline hover:underline', focusRing)}>
              {f.link.label}
            </a>
          )}
        </li>
      ))}
    </GroupedList>
  )
}

export function LockLine({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <Lock className="h-3.5 w-3.5 flex-none" aria-hidden="true" />
      {children}
    </span>
  )
}
