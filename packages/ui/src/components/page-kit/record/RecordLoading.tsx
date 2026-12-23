/**
 * A record while it opens (record rule, loading frame): the person's circle
 * and name stay where they will be, a status line says what is opening, and
 * two groups of skeleton rows hold the record's place. No shimmer (M-14).
 */
import { cn } from '../../../utils'
import { Avatar } from '../../Avatar'
import { Skeleton } from '../../Skeleton'

export interface RecordLoadingProps {
  name: string
  /** "Opening Ethan's record…" */
  label: string
  className?: string
}

const WIDTHS = (i: number) => [`${50 + ((i * 13) % 35)}%`, `${30 + ((i * 7) % 25)}%`]

function SkeletonGroup({ rows }: { rows: number }) {
  return (
    <div aria-hidden="true" className="overflow-hidden rounded-md bg-background-secondary">
      {Array.from({ length: rows }, (_, i) => {
        const [a, b] = WIDTHS(i)
        return (
          <div key={i} className="flex min-h-14 items-center gap-3 border-t-[0.5px] border-separator px-4 py-2 first:border-t-0">
            <Skeleton className="h-10 w-10 flex-none rounded-full" />
            <span className="flex min-w-0 flex-1 flex-col gap-2">
              <Skeleton style={{ width: a }} />
              <Skeleton className="h-3" style={{ width: b }} />
            </span>
            <Skeleton className="w-16 phone:hidden" />
          </div>
        )
      })}
    </div>
  )
}

export function RecordLoading({ name, label, className }: RecordLoadingProps) {
  return (
    <div className={className}>
      <div className="mb-5 flex items-start gap-4 phone:mb-4 phone:mt-1 phone:flex-col phone:items-center phone:gap-2 phone:text-center">
        <Avatar name={name} decorative className="h-18 w-18 text-2xl phone:h-22 phone:w-22 phone:text-phone-title1" />
        <div className="min-w-0 flex-1 phone:flex-none">
          <div className="font-[family-name:var(--font-display)] text-3xl font-semibold leading-9 text-text-primary phone:text-phone-title1 phone:leading-8.5">{name}</div>
          <div role="status" className={cn('text-phone-footnote leading-4.5 text-text-secondary')}>
            {label}
          </div>
        </div>
      </div>
      <SkeletonGroup rows={3} />
      <div className="h-6" />
      <SkeletonGroup rows={4} />
    </div>
  )
}
