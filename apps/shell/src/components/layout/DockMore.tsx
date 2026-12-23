/**
 * More (…) in the dock (kit `more()` and its menu, at the locked design): one
 * round glass button at the dock's end; its menu opens up from it, right
 * edges aligned, 8px above. Edit first, the rare ones next, the destructive
 * one last in danger ink, a thin line where the page asks for one.
 * A page built on the record kit keeps that kit's own More look in the dock
 * (`look="record"`, kit `am-pop` as the student record draws it): a solid
 * popover, rows a size down. Keyboard: the menu takes focus on its first
 * row; arrows move, Home/End jump, Escape closes and returns focus to More,
 * Tab closes.
 */
import { Fragment, useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { MoreHorizontal } from 'lucide-react'
import { cn } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import type { DockMoreItem } from '@edforge/config/dock-place'

const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--border-focus))]'

export function DockMore({ items, look }: { items: readonly DockMoreItem[]; look?: 'record' }) {
  const { t } = useTranslation('nav')
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const rows = useRef<(HTMLButtonElement | null)[]>([])
  const id = useId()

  useEffect(() => {
    if (!open) return
    rows.current[0]?.focus()
    const outside = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])

  const close = (refocus: boolean) => {
    setOpen(false)
    if (refocus) button.current?.focus()
  }

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const n = items.length
    const at = rows.current.findIndex((el) => el === document.activeElement)
    let next: number | null = null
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
    }
    if (next === null) return
    e.preventDefault()
    rows.current[next]?.focus()
  }

  const label = t('dock.more')
  return (
    <div ref={box} data-dock-part="" className="relative flex-none">
      <button
        ref={button}
        type="button"
        data-dock-more=""
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? `${id}-menu` : undefined}
        onClick={() => (open ? close(false) : setOpen(true))}
        className={cn('ef-dock-circ ef-glass-clear', FOCUS)}
      >
        <MoreHorizontal aria-hidden="true" strokeWidth={1.75} />
      </button>
      {open && (
        <div id={`${id}-menu`} role="menu" aria-label={label} onKeyDown={onKeyDown} data-look={look} className="ef-dk-menu">
          {items.map((item, i) => {
            const Icon = item.icon
            return (
              <Fragment key={item.label}>
                {item.divided && i > 0 && <hr role="separator" />}
                <button
                  ref={(el) => {
                    rows.current[i] = el
                  }}
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  data-destructive={item.destructive || undefined}
                  onClick={() => {
                    close(true)
                    item.onPress()
                  }}
                  className="ef-dk-mi"
                >
                  {Icon && <Icon aria-hidden="true" />}
                  <span>{item.label}</span>
                </button>
              </Fragment>
            )
          })}
        </div>
      )}
    </div>
  )
}
