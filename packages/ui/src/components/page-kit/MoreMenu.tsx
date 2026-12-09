/**
 * The ⋯ overflow menu (canvas `ex-menu`), promoted from finance's
 * ActionsMenu: `role="menu"`, arrow keys move between items, Home/End jump,
 * Escape closes and returns focus to the trigger. A disabled item keeps its
 * reason visible and in `aria-describedby`; danger items sit after a divider.
 */
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { MoreHorizontal } from 'lucide-react'
import { cn, focusRing } from '../../utils'

export interface MoreMenuItem {
  label: string
  onSelect?: () => void
  href?: string
  icon?: ReactNode
  danger?: boolean
  disabled?: boolean
  disabledReason?: string
}

export interface MoreMenuProps {
  /** Accessible name of the trigger, e.g. "More actions". */
  label: string
  items: readonly MoreMenuItem[]
  /** Words shown beside the ⋯ (the tablet's "More" pill); the trigger is then named by them. */
  text?: string
  className?: string
}

export function MoreMenu({ label, items, text, className }: MoreMenuProps) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const refs = useRef<(HTMLElement | null)[]>([])
  const id = useId()

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    const first = items.findIndex((i) => !i.disabled)
    refs.current[first >= 0 ? first : 0]?.focus()
    return () => document.removeEventListener('mousedown', onDown)
  }, [open, items])

  if (items.length === 0) return null

  const close = (focusTrigger = true) => {
    setOpen(false)
    if (focusTrigger) trigger.current?.focus()
  }

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const enabled = items.map((it, i) => (it.disabled ? -1 : i)).filter((i) => i >= 0)
    const current = refs.current.findIndex((el) => el === document.activeElement)
    const pos = Math.max(0, enabled.indexOf(current))
    let next: number | undefined
    if (e.key === 'ArrowDown') next = enabled[(pos + 1) % enabled.length]
    else if (e.key === 'ArrowUp') next = enabled[(pos - 1 + enabled.length) % enabled.length]
    else if (e.key === 'Home') next = enabled[0]
    else if (e.key === 'End') next = enabled[enabled.length - 1]
    else if (e.key === 'Escape' || e.key === 'Tab') {
      if (e.key === 'Escape') e.preventDefault()
      close(e.key === 'Escape')
      return
    } else return
    e.preventDefault()
    if (next !== undefined) refs.current[next]?.focus()
  }

  const safe = items.filter((i) => !i.danger)
  const danger = items.filter((i) => i.danger)

  const item = (it: MoreMenuItem, index: number) => {
    const reasonId = it.disabled && it.disabledReason ? `${id}-r${index}` : undefined
    const cls = cn(
      'flex w-full flex-col items-start gap-0.5 px-3 py-2 text-left text-sm no-underline outline-none',
      'focus-visible:bg-[rgb(var(--background-tertiary))] hover:bg-[rgb(var(--background-tertiary))]',
      it.danger ? 'text-[rgb(var(--state-danger-fg))]' : 'text-[rgb(var(--text-primary))]',
      it.disabled && 'cursor-not-allowed opacity-60 hover:bg-transparent',
    )
    const body = (
      <>
        <span className="flex items-center gap-2.5 font-medium">
          {it.icon}
          {it.label}
        </span>
        {reasonId && (
          <span id={reasonId} className="text-xs text-[rgb(var(--text-tertiary))]">
            {it.disabledReason}
          </span>
        )}
      </>
    )
    const setRef = (el: HTMLElement | null) => {
      refs.current[index] = el
    }
    if (it.href && !it.disabled) {
      return (
        <a key={it.label} ref={setRef} role="menuitem" tabIndex={-1} href={it.href} className={cls} onClick={(e) => { if (it.onSelect) { e.preventDefault(); it.onSelect() } close(false) }}>
          {body}
        </a>
      )
    }
    return (
      <button
        key={it.label}
        ref={setRef}
        type="button"
        role="menuitem"
        tabIndex={-1}
        aria-disabled={it.disabled || undefined}
        aria-describedby={reasonId}
        className={cls}
        onClick={() => {
          if (it.disabled) return
          close(false)
          it.onSelect?.()
        }}
      >
        {body}
      </button>
    )
  }

  return (
    <div className={cn('relative', className)} ref={root}>
      <button
        ref={trigger}
        type="button"
        aria-label={text ? undefined : label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? `${id}-menu` : undefined}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' && !open) {
            e.preventDefault()
            setOpen(true)
          }
        }}
        className={cn(
          text
            ? 'inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-xl bg-[rgb(var(--background-tertiary))] pl-1.5 pr-3.5 text-sm font-semibold text-[rgb(var(--text-primary))]'
            : 'grid h-11 w-11 place-items-center rounded-xl border border-[rgb(var(--border-secondary))] bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-secondary))]',
          'hover:bg-[rgb(var(--background-tertiary))] hover:text-[rgb(var(--text-primary))]',
          open && 'bg-[rgb(var(--background-tertiary))]',
          focusRing,
        )}
      >
        {text ? (
          <>
            <span className="grid h-7 w-7 place-items-center rounded-lg bg-[rgb(var(--text-secondary))] text-[rgb(var(--background-primary))]" aria-hidden="true">
              <MoreHorizontal className="h-4 w-4" />
            </span>
            {text}
          </>
        ) : (
          <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
        )}
      </button>
      {open && (
        <div
          id={`${id}-menu`}
          role="menu"
          aria-label={label}
          onKeyDown={onKey}
          className="absolute right-0 z-30 mt-1.5 w-64 overflow-hidden rounded-xl border border-[rgb(var(--border-secondary))] bg-[rgb(var(--background-elevated))] py-1 shadow-popover"
        >
          {safe.map((it) => item(it, items.indexOf(it)))}
          {danger.length > 0 && safe.length > 0 && <div role="separator" className="my-1 border-t border-[rgb(var(--border-secondary))]" />}
          {danger.map((it) => item(it, items.indexOf(it)))}
        </div>
      )}
    </div>
  )
}
