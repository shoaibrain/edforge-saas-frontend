/**
 * Today while it loads, as drawn (screens/shell/today, state loading): the card, the usual jobs and the
 * two lists in grey, at the sizes the loaded page takes.
 */
import { cn, OverviewPair, Skeleton, SkeletonRow, useIsPhone } from '@edforge/ui'

type List = { title?: string; lead: 'tile' | 'avatar'; rows: number }

const CARD = 'rounded-2xl border-[0.5px] border-separator bg-background-secondary'

function Rows({ lead, rows }: { lead: List['lead']; rows: number }) {
  return (
    <div className={cn(CARD, 'overflow-hidden')}>
      {Array.from({ length: rows }, (_, i) => <SkeletonRow key={i} index={i} kind="today" lead={lead} className={i > 0 ? 'border-t-[0.5px] border-separator' : undefined} />)}
    </div>
  )
}

function Status({ label }: { label: string }) {
  return <p className="sr-only" role="status">{label}</p>
}

/** A lens (student, counselor) has no row of jobs under its card. */
export function TodayLoading({ label, jobs = true, lists }: { label: string; jobs?: boolean; lists: [List, List] }) {
  const phone = useIsPhone()
  return (
    <div aria-busy="true">
      <Status label={label} />
      <div className={cn(CARD, 'mb-4.5 flex items-center gap-4 p-4.5')}>
        <div className="flex min-w-0 flex-1 flex-col gap-2.5">
          <Skeleton className="h-3 w-[30%]" />
          <Skeleton className="h-5.5 w-[58%]" />
          <Skeleton className="w-[72%]" />
        </div>
        {!phone && <Skeleton className="h-10 w-37.5 flex-none" />}
      </div>
      {jobs && (
        <div className="mb-4.5 flex gap-2 overflow-hidden">
          {[0, 1, 2].map((i) => <Skeleton key={i} className="h-9 w-37.5 flex-none" />)}
        </div>
      )}
      <OverviewPair>
        {lists.map((l, i) => (
          <section key={i} className="flex min-w-0 flex-col gap-2">
            <div className="ef-display text-lg font-semibold leading-6.5 tracking-[-0.01em]">{l.title ?? '\u00a0'}</div>
            <Rows lead={l.lead} rows={l.rows} />
          </section>
        ))}
      </OverviewPair>
    </div>
  )
}

/** A leader's side column, not on a phone: two jobs, then two lists, each under its heading. */
export function LeaderSideLoading() {
  return (
    <div aria-hidden="true">
      <div className="mb-5.5 flex flex-wrap gap-2">
        <Skeleton className="h-9 w-35" />
        <Skeleton className="h-9 w-35" />
      </div>
      {(['tile', 'avatar'] as const).map((lead) => (
        <div key={lead} className="mb-5.5">
          <div className="mt-5 mb-8 flex flex-col gap-1.5">
            <Skeleton className="h-4 w-[46%]" />
            <Skeleton className="h-3 w-[70%]" />
          </div>
          <Rows lead={lead} rows={2} />
        </div>
      ))}
    </div>
  )
}
