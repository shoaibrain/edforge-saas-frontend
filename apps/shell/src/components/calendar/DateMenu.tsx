/**
 * The date under the title as a menu (FS-20, kit `.cal-date`): "27 Mangsir to
 * 4 Poush 2083 · 13 to 19 December 2026" with a chevron, opening a month to
 * pick a day or week from. On a phone the two lines stack with no chevron and
 * the picker also names the views, since the phone has no view switch of its own.
 */
import { Popover, PopoverButton, PopoverPanel } from '@headlessui/react'
import { ChevronDown } from 'lucide-react'
import { MiniMonth, cn, focusRingInset, type CalendarDayMarks } from '@edforge/ui'

interface DateMenuView {
  id: string
  label: string
  current: boolean
}

export interface DateMenuProps {
  /** "27 Mangsir to 4 Poush 2083". */
  primary: string
  /** "13 to 19 December 2026". */
  secondary?: string
  month: { year: number; month: number }
  today: string
  selected: string
  daysOff: readonly number[]
  marks?: Readonly<Record<string, CalendarDayMarks>>
  label: string
  viewsLabel: string
  /** Phone only: the views to go to. */
  views?: readonly DateMenuView[]
  phone?: boolean
  onSelectDay: (iso: string) => void
  onMonthChange: (next: { year: number; month: number }) => void
  onChooseView?: (id: string) => void
}

export function DateMenu({ primary, secondary, month, today, selected, daysOff, marks, label, viewsLabel, views, phone, onSelectDay, onMonthChange, onChooseView }: DateMenuProps) {
  return (
    <Popover className="relative">
      <PopoverButton
        aria-haspopup="dialog"
        className={cn(
          'cursor-pointer rounded-lg border-0 bg-transparent p-0 text-start text-[rgb(var(--text-primary))]',
          phone ? 'block text-base' : 'inline-flex items-center gap-1.5 py-0.5 pe-1.5 text-sm',
          focusRingInset,
        )}
      >
        {primary}{' '}
        {secondary && (
          <span className={cn('text-[rgb(var(--text-tertiary))]', phone ? 'block text-phone-footnote' : 'ms-1.5')}>
            {!phone && <span aria-hidden="true">· </span>}
            {secondary}
          </span>
        )}
        {!phone && <ChevronDown className="h-4 w-4 flex-none text-[rgb(var(--text-secondary))]" aria-hidden="true" />}
      </PopoverButton>
      <PopoverPanel
        anchor="bottom start"
        role="dialog"
        aria-label={label}
        className="z-50 w-80 rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-elevated))] p-3 shadow-popover [--anchor-gap:4px] focus:outline-none"
      >
        {({ close }) => (
          <>
            <MiniMonth
              year={month.year}
              month={month.month}
              today={today}
              selected={selected}
              daysOff={daysOff}
              marks={marks}
              onSelect={(iso) => {
                onSelectDay(iso)
                close()
              }}
              onMonthChange={onMonthChange}
            />
            {phone && views && onChooseView && (
              <div role="group" aria-label={viewsLabel} className="mt-2 flex flex-col border-t border-[rgb(var(--separator))] pt-2">
                {views.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    aria-pressed={v.current}
                    onClick={() => {
                      onChooseView(v.id)
                      close()
                    }}
                    className={cn('min-h-11 rounded-lg px-3 text-start text-base text-[rgb(var(--text-primary))]', v.current && 'font-semibold', focusRingInset)}
                  >
                    {v.label}
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </PopoverPanel>
    </Popover>
  )
}
