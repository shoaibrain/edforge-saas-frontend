/**
 * KeyboardHelp — the shortcut panel (#717 CK-03d, CA-10; board N12). `?`
 * opens it and moves focus in; holding ⌘ shows it as a peek that leaves focus
 * where it was. Only bound keys are listed: creating, editing, deleting and
 * "Move to…" join when the calendar can write (M3, M4).
 */
import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import { cn, focusRingInset } from '../../utils'
import { useCalendarKitText } from './kit'

export interface KeyboardHelpProps {
  open: boolean
  onClose: () => void
  /** Shown while ⌘ is held: focus stays where it is. */
  peek?: boolean
  className?: string
}

export function KeyboardHelp({ open, onClose, peek, className }: KeyboardHelpProps) {
  const text = useCalendarKitText()
  const panel = useRef<HTMLDivElement>(null)
  const before = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (!open || peek) return
    before.current = document.activeElement as HTMLElement | null
    panel.current?.focus()
    const onDown = (e: PointerEvent) => {
      if (!panel.current?.contains(e.target as Node)) onClose()
    }
    document.addEventListener('pointerdown', onDown)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      if (before.current?.isConnected) before.current.focus()
    }
  }, [open, peek, onClose])

  if (!open) return null

  const rows: Array<[string, string[]]> = [
    [text.t('keys.today', 'Today'), ['T']],
    [text.t('keys.dayWeekMonth', 'Day · Week · Month'), ['D', 'W', 'M']],
    [text.t('keys.yearSchedule', 'Year · Schedule'), ['Y', 'A']],
    [text.t('keys.nextPrevious', 'Next · previous'), ['J', 'K']],
    [text.t('keys.search', 'Search'), ['/']],
    [text.t('keys.help', 'Shortcuts'), ['?']],
    [text.t('keys.close', 'Close'), ['Esc']],
  ]
  const title = text.t('keys.title', 'Keyboard shortcuts')

  return (
    <div
      ref={panel}
      role="dialog"
      aria-label={title}
      tabIndex={-1}
      data-peek={peek ? '' : undefined}
      className={cn(
        'fixed inset-x-4 top-24 z-40 mx-auto flex max-w-md flex-col gap-3 rounded-2xl border border-[rgb(var(--cal-separator))] bg-[rgb(var(--background-secondary))] p-5 shadow-popover outline-none',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className={cn('m-0 text-sm font-semibold text-[rgb(var(--text-secondary))]', !text.ne && 'uppercase')}>{text.t('keys.calendar', 'Calendar')}</h2>
        {!peek && (
          <button
            type="button"
            onClick={onClose}
            aria-label={text.t('keys.closePanel', 'Close shortcuts')}
            className={cn('flex h-11 w-11 items-center justify-center rounded-full text-[rgb(var(--text-secondary))] hover:bg-[rgb(var(--background-tertiary))]', focusRingInset)}
          >
            <X aria-hidden="true" className="h-5 w-5" />
          </button>
        )}
      </div>
      <dl className="m-0 flex flex-col gap-2">
        {rows.map(([label, keys]) => (
          <div key={label} className="flex items-center justify-between gap-4">
            <dt className="text-base text-[rgb(var(--text-primary))]">{label}</dt>
            <dd className="m-0 flex gap-1">
              {keys.map((k) => (
                <kbd
                  key={k}
                  className="min-w-7 rounded-md border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))] px-1.5 text-center font-sans text-sm font-semibold text-[rgb(var(--text-primary))]"
                >
                  {k}
                </kbd>
              ))}
            </dd>
          </div>
        ))}
      </dl>
      <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">
        {text.t('keys.footer', 'Hold ⌘ to see this. Letter keys do nothing while you type in a field.')}
      </p>
    </div>
  )
}
