/**
 * A v2 place's title and its one line under it (kit/shell.css .ph), drawn by
 * the page until the frame's top bar draws it.
 */
import type { ReactNode } from 'react'

export function PageTitle({ title, line }: { title: ReactNode; line?: ReactNode }) {
  return (
    <div className="pb-5 pt-2">
      <h1
        className={
          /* allow-arbitrary-spacing: the page title until the frame's top bar draws it, kit/shell.css .ph h1 (30px; 24px on iPad) */
          'ef-display m-0 text-[30px] leading-9 touch:text-2xl touch:leading-7.5'
        }
      >
        {title}
      </h1>
      {line && <p className="mb-0 mt-1 text-sm leading-6 text-text-secondary">{line}</p>}
    </div>
  )
}
