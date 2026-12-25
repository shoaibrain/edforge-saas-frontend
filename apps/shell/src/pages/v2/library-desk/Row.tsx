import type { ReactNode } from 'react'

export function Row({ lead, title, line, action }: { lead: ReactNode; title: ReactNode; line: ReactNode; action?: ReactNode }) {
  return (
    <li className="flex min-h-15 items-center gap-3 border-t-[0.5px] border-[rgb(var(--separator))] px-4 py-2 first:border-t-0">
      {lead}
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-semibold leading-5.5 touch:text-phone-subhead touch:leading-5">{title}</div>
        <div className="text-phone-footnote leading-5.5 text-text-secondary touch:leading-4.5">{line}</div>
      </div>
      {action}
    </li>
  )
}
