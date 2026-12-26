import { useId, type ReactNode } from 'react'
import { Button, cn } from '@edforge/ui'

export interface Need {
  key: string
  /** The day something is due, beside its line: "Now" over "Today". */
  when?: { time: string; day: string; now?: boolean }
  title: string
  sub?: string
  /** Left off while there is nowhere for it to lead. */
  action?: { label: ReactNode; onPress: () => void; busy?: boolean; done?: boolean }
}

/** What needs someone, in the order it is due; the first one's button is the filled one. */
export function NeedList({ title, rows, lead = false }: { title: string; rows: readonly Need[]; lead?: boolean }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className={lead ? 'mb-7' : 'mb-6'}>
      <h2 id={id} className="ef-display mb-2 mt-0 px-1 text-lg font-semibold leading-6.5">{title}</h2>
      <div className="overflow-hidden rounded-[var(--radius-md)] bg-background-secondary">
        {rows.map((r, i) => (
          <div key={r.key} className="flex items-center gap-3 border-t border-separator px-4 py-3.5 first:border-t-0 max-md:flex-wrap">
            {r.when && (
              <span className="flex w-18 flex-none flex-col text-phone-footnote leading-4.5 text-text-secondary">
                <b className={cn('text-phone-subhead font-semibold leading-5 tabular-nums', r.when.now ? 'text-state-danger-fg' : 'text-text-primary')}>{r.when.time}</b>
                {r.when.day}
              </span>
            )}
            <span className={cn('min-w-0 flex-1', r.when && 'max-md:basis-[calc(100%-84px)]')}>
              <b className="block text-phone-subhead font-semibold leading-5">{r.title}</b>
              {r.sub && <span className="block text-phone-footnote leading-4.5 text-text-secondary">{r.sub}</span>}
            </span>
            {r.action && (
              <Button variant={lead && i === 0 ? 'filled' : 'plain'} className={cn('flex-none', r.when && 'max-md:ml-21')} onClick={r.action.onPress} disabled={r.action.busy || r.action.done}>
                {r.action.label}
              </Button>
            )}
          </div>
        ))}
      </div>
    </section>
  )
}
