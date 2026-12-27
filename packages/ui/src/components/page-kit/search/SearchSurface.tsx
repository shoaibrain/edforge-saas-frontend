/**
 * Where search opens (rulebook 5.15, R-21, DK-13): a 620px panel under the
 * top bar on desktop, the same panel full width on iPad, and a full-height
 * sheet on a phone, where the dock hides while it is open. Escape closes it.
 * Opening puts the caret in the field, Tab stays inside, and closing hands
 * focus back to whatever opened it.
 */
import { useEffect, useRef, type ReactNode } from 'react'
import { cn } from '../../../utils'
import { useFocusTrap } from '../../../hooks/useFocusTrap'
import { enter } from './motion'

export interface SearchSurfaceProps {
  /** True on a phone: the full-height sheet instead of the panel. */
  sheet?: boolean
  onClose: () => void
  label?: string
  children: ReactNode
  className?: string
}

export function SearchSurface({ sheet = false, onClose, label = 'Search', children, className }: SearchSurfaceProps) {
  const ref = useRef<HTMLDivElement>(null)
  const scrim = useRef<HTMLDivElement>(null)
  useFocusTrap(ref, true, '[role="combobox"]')
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('[role="combobox"]')?.focus()
  }, [])
  useEffect(() => {
    enter(ref.current, sheet ? 'sheet' : 'open')
    if (!sheet) enter(scrim.current, 'fade')
  }, [sheet])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault()
        onClose()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  if (sheet) {
    return (
      <div ref={ref} role="dialog" aria-modal="true" aria-label={label} data-dock-hides="true" data-search-surface=""
        className={cn('fixed inset-0 z-50 flex flex-col bg-background-primary', className)}>
        {children}
      </div>
    )
  }
  return (
    <>
      <div ref={scrim} aria-hidden="true" onClick={onClose}
        className="fixed inset-0 z-40 bg-[color-mix(in_srgb,rgb(var(--background-overlay))_24%,transparent)]" />
      <div ref={ref} role="dialog" aria-modal="true" aria-label={label} data-search-surface=""
        className={cn(
          'fixed left-[calc(50%+var(--sidebar,0px)/2)] top-14 z-50 flex max-h-140 w-155 -translate-x-1/2 flex-col overflow-hidden rounded-[20px] bg-background-elevated shadow-[var(--shadow-popover)] dark:border-[0.5px] dark:border-separator',
          'touch:left-4 touch:right-4 touch:top-10 touch:max-h-155 touch:w-auto touch:translate-x-0',
          className,
        )}>
        {children}
      </div>
    </>
  )
}
