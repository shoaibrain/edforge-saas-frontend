/**
 * "Statement ▾": a PDF button that opens one compact bar — period chips, the
 * period's name, Download — and downloads the statement PDF for that period.
 * Each chip's tooltip gives its exact dates; Dates adds a second row with From
 * and To.
 *
 * The bar renders into `document.body`, fixed beside its button, so a
 * scrolling table (the Student Accounts list) cannot clip it; it opens below
 * the button, or above it when there is more room there.
 *
 * It closes on Escape (an open calendar closes first), a finished download or
 * a click elsewhere in the app, and focus goes back to the button. A click
 * inside it or inside a date picker does not close it: both render outside the
 * app's own root.
 */

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { DateInput, FileMark, PdfAction, cn, focusRing } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { STATEMENT_PDF_MAX_LINES, useAccountStatement, useCurrentAcademicYear, useDownloadStatementPdf } from '@edforge/finance-services'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { statementPeriods, type PeriodKey } from './statement-periods'
import { useSchoolToday } from '../../../hooks/useSchoolToday'
import { periodName, periodRange } from './period-label'
import { StatementTooLong, statementTooLong } from './StatementTooLong'
import { ReadFailed } from '../../shared/ReadFailed'

export interface StatementDownloadProps {
  schoolId: string
  accountId: string
  studentName: string
  /** The period selected when the bar opens; the account page passes its ledger's. */
  initial?: { key: PeriodKey; from: string; to: string }
  /** Stretch the button to its container at the small height (the compact row's action column). */
  fill?: boolean
  className?: string
}

/** The child of `document.body` that holds `node`: the app's root, or a portal. */
function bodyChildOf(node: Element | null): Element | null {
  let current = node
  while (current?.parentElement && current.parentElement !== current.ownerDocument.body) {
    current = current.parentElement
  }
  return current
}

const GAP = 8
const EDGE = 16

export function StatementDownload({ schoolId, accountId, studentName, initial, fill = false, className }: StatementDownloadProps) {
  const { t, i18n } = useTranslation('payments')
  const settings = useFinanceSettings()
  const yearRead = useCurrentAcademicYear(schoolId)
  const academicYear = yearRead.data
  const download = useDownloadStatementPdf()
  const rootRef = useRef<HTMLDivElement>(null)
  const barRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)

  const [open, setOpen] = useState(false)
  const [place, setPlace] = useState<CSSProperties>({ visibility: 'hidden' })
  const [key, setKey] = useState<PeriodKey>('thisMonth')
  const [customFrom, setCustomFrom] = useState('')
  const [customTo, setCustomTo] = useState('')

  const today = useSchoolToday()
  const periods = statementPeriods({ today, calendarSystem: settings.calendarSystem, academicYear })
  const keys: PeriodKey[] = [...periods.map((p) => p.key), 'custom']

  const close = (returnFocus: boolean) => {
    setOpen(false)
    if (returnFocus) triggerRef.current?.focus()
  }

  const openBar = () => {
    const start = initial?.key ?? 'thisMonth'
    setKey(keys.includes(start) ? start : 'thisMonth')
    setCustomFrom(initial?.key === 'custom' ? initial.from : '')
    setCustomTo(initial?.key === 'custom' ? initial.to : today)
    setPlace({ visibility: 'hidden' })
    setOpen(true)
  }

  useEffect(() => {
    if (!open) return
    barRef.current?.querySelector<HTMLButtonElement>('[role="radio"][aria-checked="true"]')?.focus()
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node
      if (rootRef.current?.contains(target) || barRef.current?.contains(target)) return
      const app = bodyChildOf(rootRef.current)
      if (app && !app.contains(target)) return
      setOpen(false)
    }
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape') return
      // A date input's calendar open inside the bar closes first, on its own.
      if (barRef.current?.querySelector('[aria-expanded="true"]')) return
      close(true)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  useLayoutEffect(() => {
    if (!open) return
    const position = () => {
      const button = triggerRef.current?.getBoundingClientRect()
      if (!button) return
      const height = barRef.current?.offsetHeight ?? 0
      const below = window.innerHeight - button.bottom - GAP - EDGE
      const above = button.top - GAP - EDGE
      // Opens toward the middle of the window: a button on the left starts the bar
      // where it starts, so the bar does not reach back over the side menu.
      const width = barRef.current?.offsetWidth ?? 0
      const fromLeft = button.left + width / 2 < window.innerWidth / 2
      const inside = (offset: number) => Math.max(EDGE, Math.min(offset, window.innerWidth - width - EDGE))
      const side = fromLeft ? { left: inside(button.left) } : { right: inside(window.innerWidth - button.right) }
      setPlace(
        height <= below || below >= above
          ? { top: button.bottom + GAP, ...side }
          : { bottom: window.innerHeight - button.top + GAP, ...side },
      )
    }
    position()
    window.addEventListener('resize', position)
    window.addEventListener('scroll', position, true)
    return () => {
      window.removeEventListener('resize', position)
      window.removeEventListener('scroll', position, true)
    }
  }, [open, key])

  const preset = periods.find((p) => p.key === key)
  const chosen = key === 'custom' ? { from: customFrom, to: customTo } : preset ?? periods[0]
  const invalid = !chosen.from || !chosen.to || chosen.from > chosen.to
  // Never fetches: reads the statement the ledger already loaded for this period, if any.
  const loaded = useAccountStatement(schoolId, accountId, { from: chosen.from, to: chosen.to }, { enabled: false })
  const tooLong = statementTooLong(chosen, download, loaded.data?.lines.length, STATEMENT_PDF_MAX_LINES)
  const blocked = invalid || !!tooLong

  // With Dates chosen, the two date fields show the range themselves.
  const caption =
    key === 'custom'
      ? ''
      : key === 'all'
        ? t('studentAccount.statementPicker.everything')
        : (preset && periodName(preset, i18n.language)) ?? ''
  const reversed = key === 'custom' && !!customFrom && !!customTo && customFrom > customTo

  const tooltipOf = (k: PeriodKey) => {
    if (k === 'custom') return t('studentAccount.statementPicker.customHint')
    if (k === 'all') return t('studentAccount.ledger.periods.allSub')
    const period = periods.find((p) => p.key === k)
    return period ? periodRange(period, settings, i18n.language) : ''
  }

  const onChipKey = (event: KeyboardEvent<HTMLButtonElement>) => {
    const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0
    if (!step) return
    event.preventDefault()
    const next = keys[(keys.indexOf(key) + step + keys.length) % keys.length]
    setKey(next)
    barRef.current?.querySelector<HTMLButtonElement>(`[data-period="${next}"]`)?.focus()
  }

  const submit = () => {
    if (blocked || download.isPending) return
    download.mutate(
      { schoolId, accountId, from: chosen.from, to: chosen.to, studentName },
      { onSuccess: () => close(true) },
    )
  }

  return (
    <div ref={rootRef} className={cn(fill && 'w-full', className)}>
      <PdfAction
        ref={triggerRef}
        label={t('studentAccount.statementPicker.short')}
        caret
        compact={fill}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => (open ? close(false) : openBar())}
        className={cn(fill && 'w-full justify-center')}
      />

      {open &&
        createPortal(
          <div
            ref={barRef}
            role="dialog"
            aria-label={t('studentAccount.statementPicker.title')}
            // allow-presentation-style: fixed coordinates measured from the button
            style={place}
            className="fixed z-50 flex max-w-[calc(100vw-2rem)] flex-col gap-1.5 rounded-xl border border-[rgb(var(--border-primary)/0.45)] bg-[rgb(var(--background-elevated))] p-1.5 text-left shadow-popover"
          >
            <ReadFailed reads={[yearRead]} title={t('loadFailed.year')} />
            <div className="flex flex-wrap items-center gap-1.5">
              <div
                role="radiogroup"
                aria-label={t('studentAccount.statementPicker.period')}
                className="flex gap-0.5 rounded-lg bg-[rgb(var(--background-tertiary))] p-0.5"
              >
                {keys.map((k) => {
                  const checked = k === key
                  return (
                    <button
                      key={k}
                      type="button"
                      role="radio"
                      aria-checked={checked}
                      tabIndex={checked ? 0 : -1}
                      data-period={k}
                      title={tooltipOf(k)}
                      onClick={() => setKey(k)}
                      onKeyDown={onChipKey}
                      className={cn(
                        'h-8 whitespace-nowrap rounded-md px-2.5 text-sm transition-colors',
                        focusRing,
                        checked
                          ? 'bg-[rgb(var(--background-secondary))] font-semibold text-[rgb(var(--text-primary))] shadow-sm'
                          : 'font-medium text-[rgb(var(--text-secondary))] hover:bg-[rgb(var(--background-secondary)/0.6)] hover:text-[rgb(var(--text-primary))]',
                      )}
                    >
                      {t(`studentAccount.statementPicker.chips.${k}`)}
                    </button>
                  )
                })}
              </div>
              {/* A fixed slot: switching periods never resizes the bar. */}
              <span className="w-32 truncate px-1.5 text-xs font-medium text-[rgb(var(--text-tertiary))]" aria-live="polite">
                {caption}
              </span>
              <button
                type="button"
                onClick={submit}
                aria-disabled={blocked || download.isPending || undefined}
                aria-busy={download.isPending || undefined}
                title={reversed ? t('studentAccount.statement.invalidPeriod') : undefined}
                className={cn(
                  'group/file ml-auto inline-flex h-9 min-w-32 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[rgb(var(--text-primary))] pl-2 pr-3 text-sm font-semibold text-[rgb(var(--background-secondary))] transition-opacity hover:opacity-90',
                  focusRing,
                  (blocked || download.isPending) && 'cursor-not-allowed opacity-60 hover:opacity-60',
                )}
              >
                <FileMark
                  state={download.isPending ? 'busy' : 'rest'}
                  inert={blocked}
                  className="bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-primary))]"
                />
                {download.isPending ? t('studentAccount.statementPicker.preparing') : t('studentAccount.statementPicker.download')}
              </button>
            </div>

            {tooLong && (
              // w-0 min-w-full: wrap to the bar's width rather than widen it.
              <StatementTooLong
                {...tooLong}
                presets={periods.map((p) => p.key).filter((k) => k !== key && k !== 'all')}
                onChoose={setKey}
                className="w-0 min-w-full"
              />
            )}

            {key === 'custom' && (
              <div className="flex items-center gap-1.5 px-0.5 pb-0.5">
                <DateInput
                  compact
                  value={customFrom}
                  onChange={setCustomFrom}
                  label={t('studentAccount.statement.from')}
                  placeholder={t('studentAccount.statementPicker.pickDate')}
                  calendarSystem={settings.calendarSystem}
                  today={today}
                  className="w-48"
                />
                <span className="text-xs text-[rgb(var(--text-tertiary))]" aria-hidden="true">→</span>
                <DateInput
                  compact
                  value={customTo}
                  onChange={setCustomTo}
                  label={t('studentAccount.statement.to')}
                  placeholder={t('studentAccount.statementPicker.pickDate')}
                  calendarSystem={settings.calendarSystem}
                  today={today}
                  className="w-48"
                />
                {/* Announced, and on Download's tooltip; it adds no row. */}
                <span role="alert" className="sr-only">
                  {reversed ? t('studentAccount.statement.invalidPeriod') : ''}
                </span>
              </div>
            )}
          </div>,
          document.body,
        )}
    </div>
  )
}
