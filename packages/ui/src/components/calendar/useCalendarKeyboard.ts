/**
 * useCalendarKeyboard — the calendar's shortcuts (#717 CK-03d, CA-10; plan
 * §4.4, §10.4): `t` today, `d w m y a` views (a = Schedule), `j`/`k` next and
 * previous, `/` search, `?` help, `Esc` close; holding ⌘ peeks at the help.
 *
 * Off while typing in a field, and for any key pressed with ⌘, Ctrl or Alt.
 * Shifted letters stay free: ⇧M is "Move to…" once there is something to move
 * (M4), so plain `m` alone means Month. `c`, `e` and Delete have nothing to act
 * on while the calendar is read only, so they are not bound.
 */
import { useEffect, useRef } from 'react'
import type { CalendarView } from './kit'

export interface CalendarKeyboardHandlers {
  onToday: () => void
  onView: (view: CalendarView) => void
  onNext: () => void
  onPrevious: () => void
  onSearch?: () => void
  onHelp: () => void
  onEscape?: () => void
  /** ⌘ held for `PEEK_DELAY` ms (true), then released (false). */
  onPeek?: (showing: boolean) => void
}

export const PEEK_DELAY = 500

const VIEW_KEYS: Record<string, CalendarView> = { d: 'day', w: 'week', m: 'month', y: 'year', a: 'schedule' }

/** A field that takes typing: inputs (not buttons or boxes), text areas, selects and editable content. */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  const tag = target.tagName
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true
  if (tag !== 'INPUT') return false
  const type = (target as HTMLInputElement).type
  return !['button', 'checkbox', 'radio', 'submit', 'reset', 'range', 'color', 'file'].includes(type)
}

export function useCalendarKeyboard(handlers: CalendarKeyboardHandlers, enabled = true): void {
  const ref = useRef(handlers)
  ref.current = handlers

  useEffect(() => {
    if (!enabled) return
    let timer: ReturnType<typeof setTimeout> | null = null
    let peeking = false
    const stopPeek = () => {
      if (timer) clearTimeout(timer)
      timer = null
      if (peeking) {
        peeking = false
        ref.current.onPeek?.(false)
      }
    }

    const onKeyDown = (e: KeyboardEvent) => {
      const h = ref.current
      if (e.key === 'Meta') {
        if (!timer && !peeking && h.onPeek) {
          timer = setTimeout(() => {
            timer = null
            peeking = true
            ref.current.onPeek?.(true)
          }, PEEK_DELAY)
        }
        return
      }
      if (timer) {
        clearTimeout(timer)
        timer = null
      }
      if (e.defaultPrevented || isTypingTarget(e.target)) return
      if (e.key === 'Escape') {
        h.onEscape?.()
        return
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key === '?') {
        e.preventDefault()
        h.onHelp()
        return
      }
      if (e.shiftKey) return
      const key = e.key
      if (key === '/' && h.onSearch) {
        e.preventDefault()
        h.onSearch()
      } else if (key === 't') h.onToday()
      else if (key === 'j') h.onNext()
      else if (key === 'k') h.onPrevious()
      else if (VIEW_KEYS[key]) h.onView(VIEW_KEYS[key])
    }
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Meta') stopPeek()
    }

    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', stopPeek)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', stopPeek)
      stopPeek()
    }
  }, [enabled])
}
