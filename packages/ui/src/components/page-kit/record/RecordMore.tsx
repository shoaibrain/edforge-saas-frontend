/**
 * A record's More: the 44px circle at the end of the desktop head and its
 * menu (the kit's `am-pop`): Edit first, the destructive item last in danger
 * ink, no divider. Keyboard follows the menu pattern: arrows move, Home/End
 * jump, Escape closes and returns focus to the circle, Tab closes.
 */
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { MoreHorizontal } from 'lucide-react'
import { cn, focusRing } from '../../../utils'

export interface RecordMoreItem {
  label: string
  icon?: ReactNode
  onSelect: () => void
  destructive?: boolean
}

export interface RecordMoreProps {
  /** The circle's name. @default "More" */
  label?: string
  items: readonly RecordMoreItem[]
  className?: string
}

const reduceMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

export function RecordMore({ label = 'More', items, className }: RecordMoreProps) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLSpanElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const opts = useRef<(HTMLButtonElement | null)[]>([])
  const id = useId()

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    if (menu.current && !reduceMotion()) {
      menu.current.animate?.([{ opacity: 0, transform: 'scale(.98)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' })
    }
    return () => document.removeEventListener('pointerdown', onDown)
  }, [open])

  if (items.length === 0) return null

  const close = (refocus: boolean) => {
    setOpen(false)
    if (refocus) trigger.current?.focus()
  }

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const at = opts.current.findIndex((el) => el === document.activeElement)
    const n = items.length
    let next: number | undefined
    if (e.key === 'ArrowDown') next = (at + 1) % n
    else if (e.key === 'ArrowUp') next = (at - 1 + n) % n
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = n - 1
    else if (e.key === 'Escape') {
      e.preventDefault()
      close(true)
      return
    } else if (e.key === 'Tab') {
      close(false)
      return
    } else return
    e.preventDefault()
    opts.current[next]?.focus()
  }

  const openWith = (focus: 'first' | 'last' | null) => {
    setOpen(true)
    if (focus) requestAnimationFrame(() => opts.current[focus === 'first' ? 0 : items.length - 1]?.focus())
  }

  return (
    <span ref={root} className={cn('relative inline-flex', className)}>
      <button
        ref={trigger}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? `${id}-menu` : undefined}
        onClick={() => {
          if (open) return close(false)
          // Safari does not focus a button it was clicked on, and Escape is heard from what has focus.
          trigger.current?.focus()
          openWith(null)
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            openWith(e.key === 'ArrowDown' ? 'first' : 'last')
          } else if (e.key === 'Escape' && open) {
            e.preventDefault()
            close(true)
          }
        }}
        className={cn(
          'grid h-11 w-11 place-items-center rounded-full border-0 bg-background-tertiary text-text-primary',
          'transition-colors duration-150 hover:bg-[color-mix(in_srgb,rgb(var(--text-primary))_10%,rgb(var(--background-tertiary)))]',
          focusRing,
        )}
      >
        <MoreHorizontal aria-hidden="true" className="h-5.5 w-5.5" />
      </button>
      {open && (
        <div
          ref={menu}
          id={`${id}-menu`}
          role="menu"
          aria-label={label}
          onKeyDown={onKey}
          className="absolute right-0 top-[calc(100%+6px)] z-30 min-w-66 origin-top-right rounded-2xl bg-background-elevated p-1.5 shadow-[var(--shadow-popover),0_0_0_0.5px_rgb(var(--separator))]"
        >
          {items.map((it, i) => (
            <button
              key={it.label}
              ref={(el) => {
                opts.current[i] = el
              }}
              type="button"
              role="menuitem"
              tabIndex={-1}
              onClick={() => {
                close(true)
                it.onSelect()
              }}
              className={cn(
                'flex min-h-8.5 w-full items-center gap-2 rounded-[10px] border-0 bg-transparent py-1.25 pe-3 ps-1.5 text-left text-sm leading-5.5 outline-none',
                'hover:bg-[color-mix(in_srgb,rgb(var(--text-primary))_6%,transparent)] focus-visible:bg-[color-mix(in_srgb,rgb(var(--text-primary))_6%,transparent)]',
                'touch:min-h-11 touch:text-base',
                it.destructive ? 'text-state-danger-fg' : 'text-text-primary',
              )}
            >
              <span aria-hidden="true" className="grid h-5 w-5 flex-none place-items-center text-text-primary [&_svg]:h-4 [&_svg]:w-4 [&_svg]:stroke-[2.25]">
                {it.icon}
              </span>
              {it.label}
            </button>
          ))}
        </div>
      )}
    </span>
  )
}
