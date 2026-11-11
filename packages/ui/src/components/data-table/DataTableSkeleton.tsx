import { cn } from '../../utils'

interface DataTableSkeletonProps {
  columnCount?: number
  rowCount?: number
  showActions?: boolean
  className?: string
  /** Phone card layout: stacked card placeholders instead of table rows. */
  variant?: 'table' | 'cards'
  /** Body-only (no card frame) — rendered inside DataTable under its toolbar. */
  bare?: boolean
}

export function DataTableSkeleton({
  columnCount = 5,
  rowCount = 5,
  showActions = false,
  className,
  variant = 'table',
  bare = false,
}: DataTableSkeletonProps) {
  const totalCols = showActions ? columnCount + 1 : columnCount

  if (variant === 'cards') {
    return (
      <div
        aria-busy="true"
        className={cn(
          !bare &&
            'overflow-hidden rounded-xl border border-[rgb(var(--border-primary)/0.5)] bg-[rgb(var(--background-secondary))]',
          className
        )}
      >
        <div className="flex flex-col gap-2 p-3">
          {Array.from({ length: rowCount }).map((_, i) => (
            <div
              key={i}
              className="flex flex-col gap-3 rounded-xl border border-[rgb(var(--border-secondary)/0.8)] bg-[rgb(var(--background-primary))] p-3"
            >
              <div className="flex items-start gap-3">
                <div className="h-8 w-8 flex-shrink-0 rounded-full bg-[rgb(var(--background-tertiary))] animate-pulse" />
                <div className="flex-1 space-y-1.5">
                  <div className="h-3.5 w-2/3 rounded bg-[rgb(var(--background-tertiary))] animate-pulse" />
                  <div className="h-2.5 w-1/3 rounded bg-[rgb(var(--background-tertiary))] animate-pulse" />
                </div>
                <div className="h-5 w-14 rounded-full bg-[rgb(var(--background-tertiary))] animate-pulse" />
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-2">
                {Array.from({ length: Math.min(Math.max(columnCount - 2, 2), 4) }).map((__, j) => (
                  <div key={j} className="h-3 w-3/4 rounded bg-[rgb(var(--background-tertiary))] animate-pulse" />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div
      aria-busy="true"
      className={cn(
        !bare &&
          'overflow-hidden rounded-xl border border-[rgb(var(--border-primary)/0.5)] shadow-[0_1px_3px_0_rgb(0_0_0/0.08),0_1px_2px_-1px_rgb(0_0_0/0.08)] bg-[rgb(var(--background-secondary))]',
        className
      )}
    >
      <table className="w-full">
        <thead>
          <tr className="border-b border-[rgb(var(--border-primary)/0.3)]">
            {Array.from({ length: totalCols }).map((_, i) => (
              <th
                key={i}
                className="px-4 py-2.5 text-left bg-[rgb(var(--background-tertiary))]"
              >
                <div
                  className="h-2.5 bg-[rgb(var(--border-secondary))] rounded animate-pulse"
                  style={{ width: i === 0 ? '60%' : '40%' }}
                />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rowCount }).map((_, rowIndex) => (
            <tr
              key={rowIndex}
              className="border-b border-[rgb(var(--border-secondary)/0.7)] last:border-b-0"
            >
              {Array.from({ length: columnCount }).map((_, colIndex) => (
                <td key={colIndex} className="px-4 py-2.5">
                  <div
                    className="h-3.5 bg-[rgb(var(--background-tertiary))] rounded animate-pulse"
                    style={{
                      width:
                        colIndex === 0
                          ? '80%'
                          : rowIndex % 2 === 0
                            ? '60%'
                            : '45%',
                    }}
                  />
                </td>
              ))}
              {showActions && (
                <td className="px-4 py-2.5">
                  <div className="flex justify-end gap-2">
                    <div className="w-8 h-8 bg-[rgb(var(--background-tertiary))] rounded animate-pulse" />
                  </div>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
