/**
 * "Download statement": a button that opens a small period picker and
 * downloads the statement PDF for the period chosen.
 *
 * The picker renders into `document.body`, fixed beside its button, so a
 * scrolling table (the Student Accounts list) cannot clip it. It opens on the
 * side with more room and scrolls inside when even that is short.
 *
 * It closes on Escape, Cancel, a finished download, or a click elsewhere in
 * the app. A click inside it or inside a date picker does not close it: both
 * render outside the app's own root.
 */

import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { Download, Loader2 } from 'lucide-react'
import { Button, DateInput, RadioGroup, cn } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { useCurrentAcademicYear, useDownloadStatementPdf } from '@edforge/finance-services'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { localIsoDate, statementPeriods, type PeriodKey } from './statement-periods'
import { periodRange } from './period-label'

export interface StatementDownloadProps {
  schoolId: string
  accountId: string
  studentName: string
  /** The period selected when the picker opens; the account page passes its ledger's. */
  initial?: { key: PeriodKey; from: string; to: string }
  size?: 'sm' | 'md'
  /** "Statement" instead of "Download statement", for the compact row. */
  short?: boolean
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

export function StatementDownload({
  schoolId,
  accountId,
  studentName,
  initial,
  size = 'md',
  short = false,
  className,
}: StatementDownloadProps) {
  const { t, i18n } = useTranslation('payments')
  const settings = useFinanceSettings()
  const { data: academicYear } = useCurrentAcademicYear(schoolId)
  const download = useDownloadStatementPdf()
  const titleId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)

  const [open, setOpen] = useState(false)
  const [place, setPlace] = useState<CSSProperties>({})
  const [key, setKey] = useState<PeriodKey>('thisMonth')
  const [customFrom, setCustomFrom] = useState('')
  const [customTo, setCustomTo] = useState('')

  const today = localIsoDate()
  const periods = statementPeriods({ today, calendarSystem: settings.calendarSystem, academicYear })

  const close = (returnFocus: boolean) => {
    setOpen(false)
    if (returnFocus) triggerRef.current?.focus()
  }

  const openPicker = () => {
    const start = initial?.key ?? 'thisMonth'
    setKey(start === 'academicYear' && !periods.some((p) => p.key === 'academicYear') ? 'thisMonth' : start)
    setCustomFrom(initial?.key === 'custom' ? initial.from : '')
    setCustomTo(initial?.key === 'custom' ? initial.to : today)
    setOpen(true)
  }

  useEffect(() => {
    if (!open) return
    panelRef.current?.querySelector<HTMLInputElement>('input[type="radio"]:checked')?.focus()
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node
      if (rootRef.current?.contains(target) || panelRef.current?.contains(target)) return
      const app = bodyChildOf(rootRef.current)
      if (app && !app.contains(target)) return
      setOpen(false)
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      // A date input's calendar open inside the panel closes first, on its own.
      if (panelRef.current?.querySelector('[aria-expanded="true"]')) return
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
    const GAP = 8
    const EDGE = 16
    const position = () => {
      const button = triggerRef.current?.getBoundingClientRect()
      if (!button) return
      const below = window.innerHeight - button.bottom - GAP - EDGE
      const above = button.top - GAP - EDGE
      const right = Math.max(EDGE, window.innerWidth - button.right)
      setPlace(
        below >= above
          ? { top: button.bottom + GAP, right, maxHeight: below }
          : { bottom: window.innerHeight - button.top + GAP, right, maxHeight: above },
      )
    }
    position()
    window.addEventListener('resize', position)
    window.addEventListener('scroll', position, true)
    return () => {
      window.removeEventListener('resize', position)
      window.removeEventListener('scroll', position, true)
    }
  }, [open])

  const chosen =
    key === 'custom'
      ? { from: customFrom, to: customTo }
      : periods.find((p) => p.key === key) ?? periods[0]
  const invalid = !chosen.from || !chosen.to || chosen.from > chosen.to

  const submit = () => {
    if (invalid || download.isPending) return
    download.mutate(
      { schoolId, accountId, from: chosen.from, to: chosen.to, studentName },
      { onSuccess: () => close(true) },
    )
  }

  const label = short ? t('studentAccount.statementPicker.short') : t('studentAccount.statementPicker.button')

  return (
    <div ref={rootRef} className={cn('relative', className)}>
      <Button
        ref={triggerRef}
        type="button"
        variant="outline"
        size={size}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => (open ? close(false) : openPicker())}
        className="w-full"
      >
        <Download className="h-4 w-4" aria-hidden="true" />
        {label}
      </Button>

      {open && createPortal(
        <div
          ref={panelRef}
          role="dialog"
          aria-labelledby={titleId}
          // allow-presentation-style: fixed coordinates measured from the button
          style={place}
          className="fixed z-50 flex w-88 max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-xl border border-[rgb(var(--border-secondary))] bg-[rgb(var(--background-elevated))] text-left shadow-popover"
        >
          <div className="shrink-0 px-4 pb-1 pt-3.5">
            <h2 id={titleId} className="text-sm font-semibold text-[rgb(var(--text-primary))]">
              {t('studentAccount.statementPicker.title')}
            </h2>
            <p className="mt-0.5 text-xs text-[rgb(var(--text-tertiary))]">
              {t('studentAccount.statementPicker.hint')}
            </p>
          </div>
          <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-3">
            <RadioGroup
              aria-labelledby={titleId}
              variant="card"
              className="gap-1.5"
              value={key}
              onChange={(value) => setKey(value as PeriodKey)}
              options={[
                ...periods.map((period) => ({
                  value: period.key,
                  label: t(`studentAccount.ledger.periods.${period.key}`),
                  description:
                    period.key === 'all'
                      ? t('studentAccount.ledger.periods.allSub')
                      : periodRange(period, settings, i18n.language),
                })),
                { value: 'custom', label: t('studentAccount.ledger.periods.custom') },
              ]}
            />
            {key === 'custom' && (
              <div className="grid grid-cols-2 gap-2">
                <DateInput
                  value={customFrom}
                  onChange={setCustomFrom}
                  label={t('studentAccount.statement.from')}
                  calendarSystem={settings.calendarSystem}
                />
                <DateInput
                  value={customTo}
                  onChange={setCustomTo}
                  label={t('studentAccount.statement.to')}
                  calendarSystem={settings.calendarSystem}
                />
              </div>
            )}
            {key === 'custom' && customFrom && customTo && customFrom > customTo && (
              <p role="alert" className="text-xs text-[rgb(var(--state-danger-fg))]">
                {t('studentAccount.statement.invalidPeriod')}
              </p>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-2 border-t border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] px-4 py-3">
            <span className="flex-1 text-xs text-[rgb(var(--text-tertiary))]">
              {t('studentAccount.statementPicker.downloadsPdf')}
            </span>
            <Button type="button" variant="ghost" size="sm" onClick={() => close(true)}>
              {t('studentAccount.statementPicker.cancel')}
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={submit}
              aria-disabled={invalid || download.isPending}
              className={cn((invalid || download.isPending) && 'cursor-not-allowed opacity-60')}
            >
              {download.isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {t('studentAccount.statementPicker.download')}
            </Button>
          </div>
        </div>,
        document.body,
      )}
    </div>
  )
}
