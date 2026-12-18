import { useId, type ReactNode } from 'react'
import { GroupedList, cn } from '@edforge/ui'

export const SECTION_TITLE = 'm-0 px-1 pb-2.5 text-lg font-semibold leading-6.5 text-text-primary'

/** A titled group of rows: the record's "Coming up", "Guardians", "What changed". */
export function RecordGroup({ title, footer, children, className }: { title: string; footer?: ReactNode; children: ReactNode; className?: string }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className={cn('mb-6', className)}>
      <h2 id={id} className={SECTION_TITLE}>
        {title}
      </h2>
      <GroupedList aria-label={title} footer={footer}>
        {children}
      </GroupedList>
    </section>
  )
}

export function RecordCard({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cn('rounded-2xl bg-background-secondary p-5 shadow-raised', className)}>{children}</section>
}

/** A line of facts: "**95%** present this term · GPA **3.45**". */
export function Facts({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn('m-0 text-sm leading-5.5 text-text-secondary tabular-nums [&_b]:font-semibold [&_b]:text-text-primary', className)}>{children}</p>
}

export function Banner({ tone, icon, children, action }: { tone: 'warn' | 'neutral'; icon: ReactNode; children: ReactNode; action?: ReactNode }) {
  return (
    <div
      role={tone === 'warn' ? 'status' : undefined}
      className={cn(
        'mb-5 flex items-start gap-3 rounded-xl px-3.5 py-3 text-sm leading-5',
        tone === 'warn' ? 'bg-state-warning-bg text-state-warning-fg' : 'bg-background-tertiary text-text-primary',
      )}
    >
      <span aria-hidden="true" className="mt-px flex-none">
        {icon}
      </span>
      <div className="min-w-0 flex-1">{children}</div>
      {action}
    </div>
  )
}

/** The facts' joiner, kept out of the read words. */
export function Dot() {
  return <span aria-hidden="true"> · </span>
}
