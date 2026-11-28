/**
 * Row-shaped placeholders for a list that arrives after the page: a tile
 * and two lines per row, announced once as loading.
 */
import { Skeleton, SkeletonStatus } from '@edforge/ui'

export function ListSkeleton({ rows = 3, label }: { rows?: number; label: string }) {
  return (
    <SkeletonStatus label={label}>
      <ul className="m-0 list-none p-0" aria-hidden="true">
        {Array.from({ length: rows }, (_, i) => (
          <li key={i} className="flex min-h-12 items-center gap-3.5 border-t border-[rgb(var(--border-secondary))] py-2.5 first:border-t-0">
            <Skeleton className="h-9 w-9 flex-none rounded-xl" />
            <span className="flex min-w-0 flex-1 flex-col gap-2">
              <Skeleton className="h-3.5 w-2/5" />
              <Skeleton className="h-3 w-3/5" />
            </span>
          </li>
        ))}
      </ul>
    </SkeletonStatus>
  )
}
