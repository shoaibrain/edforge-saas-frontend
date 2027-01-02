/**
 * Bikram Sambat Date Picker
 *
 * Calendar grid displaying BS months/days. Always emits Gregorian ISO dates.
 * Accepts Gregorian ISO as value, displays in BS.
 *
 * CAL-10: a date can also be typed (YYYY/MM/DD in BS, Latin or Nepali
 * digits, checked against the real month lengths), the year and month jump
 * from two selects, and `defaultYear` sets the year the calendar opens on
 * when there is no value (a birthday opens years back, not on this month).
 */

import { useState, useMemo, useCallback, useRef, useEffect, useId, useLayoutEffect, type SelectHTMLAttributes } from 'react'
import { Portal } from '@headlessui/react'
import { useTranslation } from 'react-i18next'
import {
  gregorianToBs,
  bsToGregorian,
  getBsMonthDays,
  getBsSupportedRange,
  isBsYearSupported,
} from '@aibrains/shared-types'
import { adMonthShort, bsMonthMatrix, bsMonthName, formatSchoolDate, localDigits, weekdayName } from '@edforge/date-utils'
import { CalendarGrid } from './calendar/CalendarGrid'
import { focusRingInset } from '../utils'
import { bsTypedText, parseBsTypedDate, type BsTypedDateError } from './bs-typed-date'

interface BsDatePickerProps {
  value?: string  // Gregorian ISO date
  onChange: (isoDate: string) => void
  minDate?: string  // Gregorian ISO
  maxDate?: string  // Gregorian ISO
  /** The day to open on when there is no value (e.g. the school's today); defaults to the device's day. */
  today?: string  // Gregorian ISO
  /**
   * The BS year the calendar opens on when there is no value (CAL-10), in
   * today's month: e.g. about 10 years back for a student's date of birth,
   * 30 for a staff member's. Ignored once there is a value.
   */
  defaultYear?: number
  /** Put focus in the typed-date field on open, so a date can be typed straight away. */
  autoFocusTyped?: boolean
  disabled?: boolean
  className?: string
}

/** The calendar header's year and month menus: compact, inside the picker, where a labelled Select does not fit. */
function HeaderSelect({ className, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      // allow-native-form-control: the date picker's own control, built into the shared calendar
      className={`min-w-0 rounded-lg border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] px-1.5 py-1 text-xs font-medium text-[rgb(var(--text-primary))] disabled:opacity-50 phone:min-h-11 phone:text-sm ${className ?? ''}`}
      {...props}
    />
  )
}

function deviceToday(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

export function BsDatePicker({ value, onChange, minDate, maxDate, today, defaultYear, autoFocusTyped, disabled, className }: BsDatePickerProps) {
  const { t, i18n } = useTranslation('common')
  const bsLocale = (i18n.language === 'ne' ? 'ne' : 'en') as 'en' | 'ne'
  const num = (n: number | string) => localDigits(n, bsLocale)
  const tr = (key: string, fallback: string, options?: Record<string, unknown>) =>
    t(`bsDatePicker.${key}`, { defaultValue: fallback, ...options })
  const ids = useId()

  // The value in BS, when there is one that converts.
  const valueBs = useMemo(() => {
    if (!value) return null
    try { return gregorianToBs(value) } catch { return null }
  }, [value])

  const todayBs = useMemo(() => {
    if (today) {
      try { return gregorianToBs(today) } catch { /* fall through */ }
    }
    return gregorianToBs(deviceToday())
  }, [today])

  // Where the calendar opens: the value, else `defaultYear` in today's month, else today.
  const currentBs = useMemo(() => {
    if (valueBs) return valueBs
    if (defaultYear && isBsYearSupported(defaultYear)) return { year: defaultYear, month: todayBs.month, day: 0 }
    return todayBs
  }, [valueBs, defaultYear, todayBs])

  const [viewYear, setViewYear] = useState(currentBs.year)
  const [viewMonth, setViewMonth] = useState(currentBs.month)

  // Years to jump to: the supported range, inside minDate…maxDate; newest first.
  const years = useMemo(() => {
    const range = getBsSupportedRange()
    const yearOf = (iso: string | undefined, fallback: number) => {
      if (!iso) return fallback
      try { return gregorianToBs(iso).year } catch { return fallback }
    }
    const lo = Math.max(range.min, yearOf(minDate, range.min))
    const hi = Math.min(range.max, yearOf(maxDate, range.max))
    const list: number[] = []
    for (let y = Math.max(hi, viewYear); y >= Math.min(lo, viewYear); y--) list.push(y)
    return list
  }, [minDate, maxDate, viewYear])

  // The AD months the viewed BS month spans: Chaitra 2083 is "Mar – Apr 2027", not "~2026" (#752 CAL-7).
  const adSpan = useMemo(() => {
    try {
      const first = bsToGregorian(viewYear, viewMonth, 1)
      const last = bsToGregorian(viewYear, viewMonth, getBsMonthDays(viewYear, viewMonth))
      const [fy, fm] = first.split('-').map(Number)
      const [ly, lm] = last.split('-').map(Number)
      const text = fy === ly
        ? `${adMonthShort(fm, bsLocale)} – ${adMonthShort(lm, bsLocale)} ${fy}`
        : `${adMonthShort(fm, bsLocale)} ${fy} – ${adMonthShort(lm, bsLocale)} ${ly}`
      return localDigits(text, bsLocale)
    } catch { return '' }
  }, [viewYear, viewMonth, bsLocale])

  /** A day outside minDate…maxDate cannot be picked. */
  const isOutOfRange = useCallback((day: number, bs: { year: number; month: number } = { year: viewYear, month: viewMonth }) => {
    try {
      const iso = bsToGregorian(bs.year, bs.month, day)
      return (!!minDate && iso < minDate) || (!!maxDate && iso > maxDate)
    } catch { return true }
  }, [viewYear, viewMonth, minDate, maxDate])

  const gridCells = useMemo(() => bsMonthMatrix(viewYear, viewMonth).flat(), [viewYear, viewMonth])
  const todayIso = useMemo(() => {
    try { return bsToGregorian(todayBs.year, todayBs.month, todayBs.day) } catch { return undefined }
  }, [todayBs])
  const handleIsoPick = (iso: string) => {
    if (disabled) return
    if ((minDate && iso < minDate) || (maxDate && iso > maxDate)) return
    onChange(iso)
  }
  const navigateMonth = (delta: number) => {
    let newMonth = viewMonth + delta
    let newYear = viewYear
    if (newMonth < 1) { newMonth = 12; newYear-- }
    if (newMonth > 12) { newMonth = 1; newYear++ }
    if (isBsYearSupported(newYear)) {
      setViewMonth(newMonth)
      setViewYear(newYear)
    }
  }

  const navigateYear = (delta: number) => {
    const newYear = viewYear + delta
    if (isBsYearSupported(newYear)) {
      setViewYear(newYear)
    }
  }

  const dayNames = [0, 1, 2, 3, 4, 5, 6].map((d) => weekdayName(d, bsLocale, 'narrow'))

  // ---- Typed entry (CAL-10) ----
  const [typed, setTyped] = useState(() => (valueBs ? bsTypedText(valueBs) : ''))
  const [typedError, setTypedError] = useState<BsTypedDateError | null>(null)
  const typedRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (autoFocusTyped && !disabled) {
      typedRef.current?.focus()
      // The shown date is selected, so typing a new one replaces it instead of adding to it.
      typedRef.current?.select()
    }
  }, [autoFocusTyped, disabled])

  const example = num(bsTypedText(valueBs ?? (todayBs.day ? todayBs : { ...todayBs, day: 1 })))
  const dateText = (iso: string) => {
    try { const bs = gregorianToBs(iso); return `${num(bs.day)} ${bsMonthName(bs.month, bsLocale)} ${num(bs.year)}` } catch { return iso }
  }
  const errorText = (e: BsTypedDateError): string => {
    switch (e.code) {
      case 'format': return tr('errors.format', 'Type the date as YYYY/MM/DD in BS, e.g. {{example}}.', { example })
      case 'year': return tr('errors.year', 'The year must be between {{min}} and {{max}} BS.', { min: num(e.min), max: num(e.max) })
      case 'month': return tr('errors.month', 'The month must be 01 to 12.')
      case 'day': return tr('errors.day', '{{month}} {{year}} has {{days}} days.', { month: bsMonthName(e.month, bsLocale), year: num(e.year), days: num(e.days) })
      case 'after': return tr('errors.after', 'Pick a date on or before {{date}}.', { date: dateText(e.limit) })
      case 'before': return tr('errors.before', 'Pick a date on or after {{date}}.', { date: dateText(e.limit) })
    }
  }

  /**
   * Read the typed text: a good date is picked (and shown); otherwise say why. Empty text does nothing.
   * `confirm` (Enter) picks it even when it is the date already chosen, so a popup closes on it.
   */
  const commitTyped = (confirm = false): boolean => {
    if (!typed.trim()) { setTypedError(null); return false }
    const parsed = parseBsTypedDate(typed, { minDate, maxDate })
    if (!parsed.ok) { setTypedError(parsed.error); return false }
    setTypedError(null)
    setViewYear(parsed.year)
    setViewMonth(parsed.month)
    if (confirm || parsed.iso !== value) onChange(parsed.iso)
    return true
  }

  const typedId = `${ids}-typed`
  const hintId = `${ids}-hint`
  const errorId = `${ids}-error`

  return (
    <div
      className={`bg-[rgb(var(--background-primary))] border border-[rgb(var(--border-primary))] rounded-xl shadow-popover p-2 w-80 phone:w-[min(22rem,calc(100vw-1rem))] phone:p-1 ${className || ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={`Bikram Sambat calendar: ${bsMonthName(viewMonth, bsLocale)} ${viewYear}`}
    >
      {/* Typed date (CAL-10) */}
      <div className="mb-2">
        <label htmlFor={typedId} className="block text-xs font-medium text-[rgb(var(--text-secondary))] mb-1">
          {tr('typedLabel', 'Type the date (BS)')}
        </label>
        <input
          // allow-native-form-control: the date picker's own control, built into the shared calendar
          id={typedId}
          ref={typedRef}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          spellCheck={false}
          placeholder="YYYY/MM/DD"
          value={typed}
          disabled={disabled}
          aria-invalid={typedError ? true : undefined}
          aria-describedby={typedError ? `${errorId} ${hintId}` : hintId}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => { setTyped(e.target.value); if (typedError) setTypedError(null) }}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return
            // Never submit the surrounding form from the picker.
            e.preventDefault()
            e.stopPropagation()
            commitTyped(true)
          }}
          onBlur={() => { if (typed.trim() && (!valueBs || typed.trim() !== bsTypedText(valueBs))) commitTyped() }}
          // 16px and 44px tall on phones, so iOS Safari does not zoom into the field.
          className={`w-full px-2.5 py-1.5 rounded-lg border bg-[rgb(var(--background-secondary))] text-sm phone:min-h-11 phone:text-base font-mono tabular-nums text-[rgb(var(--text-primary))] ${typedError ? 'border-[rgb(var(--state-danger-fg))]' : 'border-[rgb(var(--border-primary))]'} ${focusRingInset}`}
        />
        <p id={hintId} className="mt-1 text-xs text-[rgb(var(--text-tertiary))]">
          {tr('typedHint', 'YYYY/MM/DD, e.g. {{example}}', { example })}
        </p>
        {typedError && (
          <p id={errorId} role="alert" className="mt-1 text-xs text-[rgb(var(--state-danger-fg))]">
            {errorText(typedError)}
          </p>
        )}
      </div>

      {/* Year navigation */}
      <div className="flex items-center justify-between gap-1 mb-1">
        <button
          type="button"
          onClick={() => navigateYear(-1)}
          className="p-1 rounded text-xs text-[rgb(var(--text-tertiary))] hover:bg-[rgb(var(--background-tertiary))] hover:text-[rgb(var(--text-primary))] transition-colors phone:inline-flex phone:min-h-11 phone:min-w-11 phone:items-center phone:justify-center phone:text-sm"
          aria-label={`Previous year: ${viewYear - 1}`}
        >
          &laquo;
        </button>
        <HeaderSelect
          aria-label={tr('year', 'Year')}
          value={viewYear}
          disabled={disabled}
          onChange={(e) => setViewYear(Number(e.target.value))}
        >
          {years.map((y) => (
            <option key={y} value={y}>{num(y)} BS</option>
          ))}
        </HeaderSelect>
        <button
          type="button"
          onClick={() => navigateYear(1)}
          className="p-1 rounded text-xs text-[rgb(var(--text-tertiary))] hover:bg-[rgb(var(--background-tertiary))] hover:text-[rgb(var(--text-primary))] transition-colors phone:inline-flex phone:min-h-11 phone:min-w-11 phone:items-center phone:justify-center phone:text-sm"
          aria-label={`Next year: ${viewYear + 1}`}
        >
          &raquo;
        </button>
      </div>

      {/* Month navigation */}
      <div className="flex items-center justify-between gap-1 mb-2">
        <button
          type="button"
          onClick={() => navigateMonth(-1)}
          className="p-1.5 rounded-lg hover:bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))] transition-colors phone:inline-flex phone:min-h-11 phone:min-w-11 phone:items-center phone:justify-center"
          aria-label="Previous month"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m15 18-6-6 6-6"/></svg>
        </button>
        <div className="flex flex-col items-center">
          <HeaderSelect
            aria-label={tr('month', 'Month')}
            value={viewMonth}
            disabled={disabled}
            onChange={(e) => setViewMonth(Number(e.target.value))}
            className="font-semibold text-sm"
          >
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
              <option key={m} value={m}>{bsMonthName(m, bsLocale)}</option>
            ))}
          </HeaderSelect>
          <div className="text-xs text-[rgb(var(--text-tertiary))]">
            {adSpan}
          </div>
        </div>
        <button
          type="button"
          onClick={() => navigateMonth(1)}
          className="p-1.5 rounded-lg hover:bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))] transition-colors phone:inline-flex phone:min-h-11 phone:min-w-11 phone:items-center phone:justify-center"
          aria-label="Next month"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m9 18 6-6-6-6"/></svg>
        </button>
      </div>

      {/* Day headers */}
      <div className="grid grid-cols-7 mb-1">
        {dayNames.map(d => (
          <div key={d} className="text-center text-xs font-semibold text-[rgb(var(--text-tertiary))] py-1">
            {d}
          </div>
        ))}
      </div>

      {/* Day grid: the shared CalendarGrid, month density, one day picked. */}
      <div>
        <CalendarGrid
          days={gridCells}
          density="month"
          selection="single"
          value={value || null}
          today={todayIso}
          label={tr('calendarLabel', `${bsMonthName(viewMonth, bsLocale)} ${viewYear}`, { month: bsMonthName(viewMonth, bsLocale), year: num(viewYear) })}
          disabled={(c) => disabled || !c.inMonth || isOutOfRange(c.bs.day, c.bs)}
          dayLabel={(c) => `${c.bs.day} ${bsMonthName(c.bs.month, bsLocale)} ${c.bs.year}`}
          onChange={(v) => { if (typeof v === 'string') handleIsoPick(v) }}
          onPage={navigateMonth}
        />
      </div>

      {/* Selected date display */}
      {value && (
        <div className="mt-2 pt-2 border-t border-[rgb(var(--border-secondary))] text-xs text-[rgb(var(--text-tertiary))] flex justify-between">
          <span>BS: {currentBs.year}/{String(currentBs.month).padStart(2, '0')}/{String(currentBs.day).padStart(2, '0')}</span>
          <span>AD: {value}</span>
        </div>
      )}
    </div>
  )
}

/**
 * DateInput wrapper — renders BS picker or standard date input
 * based on school's calendar system. Uses portal for popup to avoid
 * clipping in modals and overflow containers.
 */
interface DateInputProps {
  /** Id for the field (the native input, or the BS picker's button), so an outside <label htmlFor> names it. */
  id?: string
  value?: string
  onChange: (isoDate: string) => void
  calendarSystem?: string
  label?: string
  error?: string
  disabled?: boolean
  className?: string
  /**
   * One 32px line for toolbars and bars: the label becomes a muted prefix
   * inside the field (and its accessible name) instead of a line above it.
   */
  compact?: boolean
  /** Shown when there is no date. */
  placeholder?: string
  /** Latest selectable ISO date, in both the native and the BS picker (typed values are still the caller's to validate). */
  max?: string
  /** The day the BS picker opens on when there is no value (the school's today). */
  today?: string
  /**
   * The BS year the picker opens on when there is no value (CAL-10): about
   * 10 years back for a student's date of birth, 30 for staff. BS only.
   */
  defaultYear?: number
}

export function DateInput({ id, value, onChange, calendarSystem = 'gregorian', label, error, disabled, className, compact = false, placeholder, max, today, defaultYear }: DateInputProps) {
  const { i18n } = useTranslation()
  const bsLocale = (i18n.language === 'ne' ? 'ne' : 'en') as 'en' | 'ne'
  const [showPicker, setShowPicker] = useState(false)
  // The date field's label points at it even when the caller passes no id.
  const autoId = useId()
  const fieldId = id ?? autoId
  const triggerRef = useRef<HTMLButtonElement>(null)
  const popupRef = useRef<HTMLDivElement>(null)

  // Click-outside-to-close
  useEffect(() => {
    if (!showPicker) return
    const handleMouseDown = (e: MouseEvent) => {
      if (
        popupRef.current && !popupRef.current.contains(e.target as Node) &&
        triggerRef.current && !triggerRef.current.contains(e.target as Node)
      ) {
        setShowPicker(false)
      }
    }
    document.addEventListener('mousedown', handleMouseDown)
    return () => document.removeEventListener('mousedown', handleMouseDown)
  }, [showPicker])

  // Captured at the window and stopped, so an enclosing dialog (Modal /
  // Drawer / Sheet) doesn't also close on the same Escape.
  useEffect(() => {
    if (!showPicker) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      e.preventDefault()
      setShowPicker(false)
      triggerRef.current?.focus()
    }
    window.addEventListener('keydown', handleKeyDown, true)
    return () => window.removeEventListener('keydown', handleKeyDown, true)
  }, [showPicker])

  // Re-place the popup when the window changes size (a phone rotating) while it is open.
  const [, setViewport] = useState(0)
  useEffect(() => {
    if (!showPicker) return
    const onResize = () => setViewport((n) => n + 1)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [showPicker])

  // The panel's own height, measured so it is placed where all of it can be reached.
  const [popupHeight, setPopupHeight] = useState(0)
  useLayoutEffect(() => {
    const height = showPicker ? (popupRef.current?.scrollHeight ?? 0) : 0
    if (height !== popupHeight) setPopupHeight(height)
  }, [showPicker, popupHeight])

  // Calculate popup position
  const getPopupStyle = (): React.CSSProperties => {
    if (!triggerRef.current) return { position: 'fixed', top: 0, left: 0 }
    const rect = triggerRef.current.getBoundingClientRect()
    // The panel is 20rem, or on a phone up to 22rem and never wider than the screen less 1rem; keep 8px clear on both sides.
    const width = window.innerWidth < 768 ? Math.min(352, window.innerWidth - 16) : 320
    // Under the field if it fits there, else above it, else over it from as low as it fits; a screen
    // shorter than the panel gets a panel that scrolls.
    const lowest = window.innerHeight - 8 - popupHeight
    const below = rect.bottom + 4
    const above = rect.top - 4 - popupHeight
    const top = below <= lowest ? below : above >= 8 ? above : Math.max(8, lowest)

    return {
      position: 'fixed',
      left: Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)),
      top,
      // Scrolls if it grows afterwards (an error under the typed date) or the screen is shorter than it.
      maxHeight: window.innerHeight - top - 8,
      overflowY: 'auto',
      zIndex: 9999,
    }
  }

  if (calendarSystem === 'bikram_sambat') {
    const displayValue = value
      ? (() => { try { const bs = gregorianToBs(value); return `${bs.day} ${bsMonthName(bs.month, bsLocale)} ${bs.year}` } catch { return value } })()
      : ''

    const labelId = `${fieldId}-label`
    const shownId = `${fieldId}-shown`
    const withLabel = !!label && !compact
    return (
      <div className={className}>
        {withLabel && <label id={labelId} htmlFor={fieldId} className="block text-xs font-medium text-[rgb(var(--text-secondary))] mb-1.5">{label}</label>}
        <button
          id={fieldId}
          ref={triggerRef}
          type="button"
          disabled={disabled}
          aria-haspopup="dialog"
          aria-expanded={showPicker}
          aria-label={compact && label ? `${label}: ${displayValue || placeholder || 'Select date (BS)'}` : undefined}
          // Named by its label and the date it shows ("Received on 12 Mangsir 2083").
          aria-labelledby={withLabel ? `${labelId} ${shownId}` : undefined}
          onClick={() => !disabled && setShowPicker(!showPicker)}
          className={`
            w-full flex items-center text-left transition-all border bg-[rgb(var(--background-secondary))]
            ${compact ? 'h-8 gap-1.5 px-2.5 rounded-lg text-sm whitespace-nowrap phone:h-11' : 'min-h-10 gap-2 px-3 py-2 rounded-[var(--radius-sm)] text-sm touch:min-h-11 touch:text-base phone:min-h-11 phone:text-base'}
            ${showPicker
              ? 'border-[rgb(var(--border-focus))] ring-2 ring-[rgb(var(--border-focus)/0.24)]'
              : 'border-[rgb(var(--border-primary))] hover:border-[rgb(var(--border-secondary))]'
            }
            bg-[rgb(var(--background-secondary))]
            ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
          `}
        >
          {compact && label ? (
            <span className="shrink-0 text-xs font-medium text-[rgb(var(--text-tertiary))]">{label}</span>
          ) : (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-[rgb(var(--text-tertiary))] flex-shrink-0"><rect width="18" height="18" x="3" y="4" rx="2" ry="2"/><line x1="16" x2="16" y1="2" y2="6"/><line x1="8" x2="8" y1="2" y2="6"/><line x1="3" x2="21" y1="10" y2="10"/></svg>
          )}
          <span id={shownId} className={`${compact ? 'min-w-0 flex-1 truncate font-medium ' : ''}${displayValue ? 'text-[rgb(var(--text-primary))]' : 'text-[rgb(var(--text-tertiary))]'}`}>
            {displayValue || placeholder || 'Select date (BS)'}
          </span>
          {value && !disabled ? (
            <span
              role="button"
              tabIndex={-1}
              onClick={(e) => { e.stopPropagation(); onChange(''); setShowPicker(false) }}
              className="ml-auto flex shrink-0 items-center justify-center text-[rgb(var(--text-tertiary))] hover:text-[rgb(var(--text-primary))] transition-colors phone:-mr-2.5 phone:h-11 phone:w-11"
              aria-label="Clear date"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" x2="6" y1="6" y2="18"/><line x1="6" x2="18" y1="6" y2="18"/></svg>
            </span>
          ) : compact ? (
            // Keep the clear button's slot so the field does not change size when a date is picked.
            <span className="ml-auto h-3.5 w-3.5 shrink-0 phone:-mr-2.5 phone:h-11 phone:w-11" aria-hidden="true" />
          ) : null}
        </button>
        {/* Headless Portal: inside a Headless dialog the popup registers as
            one of the dialog's roots, so picking a day isn't an outside click
            and the focus trap admits the calendar. */}
        {showPicker && (
          <Portal>
            <div ref={popupRef} style={getPopupStyle()}>
              <BsDatePicker
                value={value}
                onChange={(iso) => { onChange(iso); setShowPicker(false) }}
                maxDate={max}
                today={today}
                defaultYear={defaultYear}
                // With a keyboard and mouse, open straight into the typed field; on a
                // touch screen that would raise the keyboard over the calendar.
                autoFocusTyped={typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: fine)')?.matches}
                disabled={disabled}
              />
            </div>
          </Portal>
        )}
        {error && <p className="text-xs text-[rgb(var(--state-danger-fg))] mt-1">{error}</p>}
      </div>
    )
  }

  // Standard Gregorian date input
  if (compact) {
    return (
      <div className={className}>
        <label className={`flex h-8 items-center gap-1.5 rounded-lg phone:h-11 border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] pl-2.5 pr-1.5 text-sm focus-within:ring-2 focus-within:ring-[rgb(var(--border-focus))]`}>
          {label && <span className="whitespace-nowrap text-xs font-medium text-[rgb(var(--text-tertiary))]">{label}</span>}
          <input
            // allow-native-form-control: the date picker's own control, built into the shared calendar
            id={id}
            type="date"
            value={value || ''}
            max={max}
            onChange={(e) => onChange(e.target.value)}
            disabled={disabled}
            className="min-w-0 flex-1 bg-transparent font-medium text-[rgb(var(--text-primary))] outline-none"
          />
        </label>
        {error && <p className="text-xs text-[rgb(var(--state-danger-fg))] mt-1">{error}</p>}
      </div>
    )
  }
  return (
    <div className={className}>
      {label && <label htmlFor={fieldId} className="block text-xs font-medium text-[rgb(var(--text-secondary))] mb-1.5">{label}</label>}
      {/* At rest the field reads as the school writes dates ("Feb 10, 2027"); with focus the native parts show, to type into. */}
      <span className="group relative block">
        <input
          // allow-native-form-control: the date picker's own control, built into the shared calendar
          id={fieldId}
          type="date"
          value={value || ''}
          max={max}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          // 16px on phones so iOS Safari does not zoom into the field.
          className={`block w-full min-h-10 px-3 py-2 rounded-[var(--radius-sm)] border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] text-sm touch:min-h-11 touch:text-base phone:min-h-11 phone:text-base transition-all ${value ? '[&:not(:focus)]:text-transparent [&:not(:focus)::-webkit-datetime-edit]:opacity-0' : ''} ${focusRingInset}`}
        />
        {value ? (
          <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-3 right-10 flex items-center truncate text-sm leading-5.5 text-[rgb(var(--text-primary))] touch:text-base phone:text-base group-focus-within:hidden">
            {formatSchoolDate(value, 'medium', { calendar: 'gregorian', language: i18n.language })}
          </span>
        ) : null}
      </span>
      {error && <p className="text-xs text-[rgb(var(--state-danger-fg))] mt-1">{error}</p>}
    </div>
  )
}
