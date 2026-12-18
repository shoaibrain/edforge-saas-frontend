import { useId, type ReactNode } from 'react'
import { GroupedList } from '@edforge/ui'

/**
 * A grouped list under the frames' sentence-case group label (".gh": 13px,
 * semibold, secondary). GroupedList's own header is the uppercase kit label,
 * which the pending screens don't use. `section` is the frames' section head
 * (".sect-h h2.gh": 18px display, secondary).
 */
export function LabelledGroup({ label, children, section = false }: { label: ReactNode; children: ReactNode; section?: boolean }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="flex flex-col">
      <h2
        id={id}
        className={
          section
            ? 'ef-display m-0 mx-1 mb-2 text-lg font-semibold leading-6.5 text-[rgb(var(--text-secondary))]'
            : 'm-0 mx-4 mb-1.5 text-phone-footnote font-semibold leading-4.5 text-[rgb(var(--text-secondary))]'
        }
      >
        {label}
      </h2>
      <GroupedList>{children}</GroupedList>
    </section>
  )
}
