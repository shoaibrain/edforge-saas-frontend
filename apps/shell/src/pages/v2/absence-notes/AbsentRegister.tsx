/** Today's absent children by class, each a face; the office taps one to leave their family out. */
import { Check } from 'lucide-react'
import { Avatar, cn, focusRing } from '@edforge/ui'
import { card, heading, quiet } from './parts'
import { holdWords, type ClassGroup } from './model'

const face = 'flex min-h-12 w-full items-center gap-2.5 rounded-xl border-0 bg-transparent px-2 py-1.5 text-start font-[inherit] text-text-primary'

export function AbsentRegister({ groups, leftOut, onToggle, asOf, why }: {
  groups: readonly ClassGroup[]
  leftOut?: ReadonlySet<string>
  /** Absent: the page is read only. */
  onToggle?: (studentId: string) => void
  asOf?: string
  /** Says why a family can't be texted. */
  why?: boolean
}) {
  return (
    <section aria-label="Absent today, by class" className={cn(card, 'min-w-0 px-5 pb-3.5 pt-4.5')}>
      <h2 className={heading}>Absent today</h2>
      <p className={cn('mb-3 mt-1', quiet)}>
        {[asOf && `From attendance at ${asOf}.`, onToggle && 'Tap a child to leave their family out.'].filter(Boolean).join(' ')}
      </p>
      <div className="border-t-[0.5px] border-separator pt-1 md:columns-2 md:gap-6">
        {groups.map((g) => (
          <div key={g.key} className="break-inside-avoid pb-1.5 pt-2.5">
            <h3 className="m-0 mb-1.5 text-phone-footnote font-semibold leading-4.5 text-text-secondary">{g.label}</h3>
            <ul className="m-0 grid list-none gap-0.5 p-0">
              {g.children.map((c) => {
                // With no approved note nobody is held back yet.
                const on = (!c.hold || (!why && c.hold !== 'here')) && !leftOut?.has(c.studentId)
                const faded = !!onToggle && !on
                const sub = c.hold && why ? holdWords[c.hold] : null
                const body = (
                  <>
                    <Avatar decorative name={c.name} personKind="student" className={cn('h-9 w-9 flex-none text-sm', faded && 'opacity-40')} />
                    <span className="min-w-0 flex-1">
                      <b className={cn('block text-phone-subhead font-medium leading-5.25', faded && 'text-text-secondary')}>{c.name}</b>
                      {sub && <small className="block text-phone-footnote leading-4.5 text-text-secondary">{sub}</small>}
                    </span>
                  </>
                )
                return (
                  <li key={c.studentId} data-clarity-mask="true">
                    {onToggle ? (
                      <button
                        type="button"
                        aria-pressed={on}
                        aria-disabled={c.hold ? true : undefined}
                        onClick={() => {
                          if (!c.hold) onToggle(c.studentId)
                        }}
                        className={cn(face, !c.hold && 'cursor-pointer hover:bg-background-tertiary', focusRing)}
                      >
                        {body}
                        {on && (
                          <span aria-hidden="true" className="grid h-5.5 w-5.5 flex-none place-items-center rounded-full bg-[rgb(var(--tint))] text-background-secondary">
                            <Check className="h-3.5 w-3.5 stroke-3" />
                          </span>
                        )}
                      </button>
                    ) : (
                      <div className={face}>{body}</div>
                    )}
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </div>
    </section>
  )
}
