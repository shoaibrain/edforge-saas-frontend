/**
 * The ledger's small menus (AC-10): a row's ⋯ (Has marks, Exempt) and Bring
 * marks in. Each choice carries one quiet line saying what it does. Opens
 * under its trigger; arrows move, Escape and a click outside close it.
 */
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { cn } from '@edforge/ui'

interface MarkMenuItem {
  id: string
  label: string
  hint: string
  /** A choice of one (the row's state): drawn as a radio item. */
  checked?: boolean
  onSelect: () => void
}

export interface MarkMenuProps {
  label: string
  items: readonly MarkMenuItem[]
  trigger: (p: { open: boolean; toggle: () => void; props: Record<string, unknown> }) => ReactNode
  align?: 'start' | 'end'
  className?: string
}

export function MarkMenu({ label, items, trigger, align = 'end', className }: MarkMenuProps) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const id = useId()

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    const on = items.findIndex((i) => i.checked)
    refs.current[on >= 0 ? on : 0]?.focus()
    return () => document.removeEventListener('mousedown', onDown)
  }, [open, items])

  const close = () => {
    setOpen(false)
    root.current?.querySelector<HTMLElement>('[aria-haspopup="menu"]')?.focus()
  }
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const at = refs.current.findIndex((el) => el === document.activeElement)
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const n = items.length
      refs.current[(at + (e.key === 'ArrowDown' ? 1 : n - 1)) % n]?.focus()
    } else if (e.key === 'Escape') {
      e.preventDefault()
      close()
    } else if (e.key === 'Tab') setOpen(false)
  }

  return (
    <div ref={root} className={cn('relative', className)}>
      {trigger({ open, toggle: () => setOpen((o) => !o), props: { 'aria-haspopup': 'menu', 'aria-expanded': open, 'aria-controls': open ? `${id}-menu` : undefined } })}
      {open && (
        <div
          id={`${id}-menu`}
          role="menu"
          aria-label={label}
          onKeyDown={onKey}
          className={cn('ef-glass absolute top-full z-30 mt-1.5 w-75 rounded-2xl p-1.5 shadow-lg', align === 'end' ? 'right-0' : 'left-0')}
        >
          {items.map((it, i) => (
            <button
              key={it.id}
              ref={(el) => {
                refs.current[i] = el
              }}
              type="button"
              role={it.checked === undefined ? 'menuitem' : 'menuitemradio'}
              aria-checked={it.checked === undefined ? undefined : it.checked}
              tabIndex={-1}
              onClick={() => {
                setOpen(false)
                it.onSelect()
              }}
              className="flex w-full flex-col items-start rounded-xl px-3 py-2.5 text-left text-base font-semibold leading-5 text-text-primary outline-none hover:bg-tint-soft focus-visible:bg-tint-soft"
            >
              {it.label}
              <small className="text-sm font-normal leading-4.5 text-text-secondary">{it.hint}</small>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
