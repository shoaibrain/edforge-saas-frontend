/**
 * Cards that each say one thing to do now (canvas `gc-now`/`gc-card`): a
 * tone dot, a title, one sentence and one action. A card is a link when it
 * has `href`, a button when it has `onClick`.
 *
 * `variant="fix"` is the one "To fix" column (round 4, R4-5): the band's last
 * column, replacing the TO DO / TO CHECK chip panels. Each item is a count and
 * a label, and pressing it applies its list filter (`check=` or `flag=`);
 * pressing it again takes the filter off. An item with nothing to fix is left
 * out, and so is one whose count is not known yet (never shown as 0).
 */
import type { ReactNode } from 'react'
import { cn, focusRing } from '../../utils'
import { Flag, PulseSection, type PulseTone } from './Pulse'
import { useKitText } from './kit-labels'

export interface TodoCard {
  id: string
  tone: PulseTone
  title: ReactNode
  body: ReactNode
  cta: ReactNode
  href?: string
  onClick?: () => void
}

/** The URL keys a To fix item filters a list by. */
export type FixFilterKey = 'check' | 'flag'

export interface FixItem {
  id: string
  tone: PulseTone
  /** How many need fixing. `null` / `undefined`: not known yet, so the item is left out. */
  count: number | null | undefined
  /** "Below 90%", "No guardian phone". */
  label: string
  /** The filter it applies: `?check=duplicates`, `?flag=below90`. */
  filter: { key: FixFilterKey; value: string }
}

interface CardsProps {
  variant?: 'cards'
  items: readonly TodoCard[]
  label: string
  className?: string
}

interface FixProps {
  variant: 'fix'
  items: readonly FixItem[]
  /** The filters the list has on now, read from the URL. */
  active?: Partial<Record<FixFilterKey, string>>
  /** Put a filter on (`value`) or take it off (`undefined`). */
  onApply: (key: FixFilterKey, value: string | undefined) => void
  /** The column's name; "To fix" when left out. */
  label?: string
}

export type TodoCardsProps = CardsProps | FixProps

const DOT: Record<PulseTone, string> = {
  blue: 'bg-[rgb(var(--crayon-blue))]',
  violet: 'bg-[rgb(var(--crayon-violet))]',
  orange: 'bg-[rgb(var(--crayon-orange))]',
  teal: 'bg-[rgb(var(--crayon-teal))]',
  gold: 'bg-[rgb(var(--crayon-gold))]',
  red: 'bg-[rgb(var(--crayon-red))]',
}

export function TodoCards(props: TodoCardsProps) {
  if (props.variant === 'fix') return <ToFix {...props} />
  const { items, label, className } = props
  return (
    <ul aria-label={label} className={cn('grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3', className)}>
      {items.map((item) => {
        const inner = (
          <>
            <i aria-hidden="true" className={cn('mt-1.5 block h-2.5 w-2.5 shrink-0 rounded-full', DOT[item.tone])} />
            <span className="min-w-0">
              <b className="block text-base font-semibold text-[rgb(var(--text-primary))]">{item.title}</b>
              <span className="block text-sm text-[rgb(var(--text-secondary))]">{item.body}</span>
              <em className="mt-1.5 block text-sm font-semibold not-italic text-[rgb(var(--crayon-violet-ink))]">{item.cta} →</em>
            </span>
          </>
        )
        const cls = cn(
          'flex h-full w-full items-start gap-3 rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] px-4 py-3.5 text-left no-underline transition-shadow hover:shadow-md',
          focusRing,
        )
        return (
          <li key={item.id}>
            {item.href ? (
              <a className={cls} href={item.href} onClick={item.onClick ? (e) => { e.preventDefault(); item.onClick?.() } : undefined}>
                {inner}
              </a>
            ) : (
              <button type="button" className={cls} onClick={item.onClick}>
                {inner}
              </button>
            )}
          </li>
        )
      })}
    </ul>
  )
}

function ToFix({ items, active, onApply, label }: FixProps) {
  const kit = useKitText()
  const name = label ?? kit.toFix
  const pressed = (item: FixItem) => active?.[item.filter.key] === item.filter.value
  // A pressed item stays, even at 0, so the filter can be taken off where it was put on.
  const shown = items.filter((item) => pressed(item) || (typeof item.count === 'number' && item.count > 0))
  const allKnown = items.every((item) => typeof item.count === 'number')
  if (shown.length === 0 && !allKnown) return null
  return (
    <PulseSection tone="orange" label={name} caption={shown.length === 0 ? kit.toFixNone : undefined}>
      {shown.length > 0 && (
        <span role="group" aria-label={name} className="flex flex-wrap gap-2">
          {shown.map((item) => (
            <Flag
              key={item.id}
              tone={item.tone}
              count={kit.n(item.count ?? 0)}
              label={item.label}
              pressed={pressed(item)}
              onClick={() => onApply(item.filter.key, pressed(item) ? undefined : item.filter.value)}
            />
          ))}
        </span>
      )}
    </PulseSection>
  )
}
