/**
 * Why a statement PDF cannot be made for this period, with the shorter period
 * presets to pick instead. Shown before the download when the loaded
 * statement already has more lines than one PDF holds, and after the server
 * refuses with 422 STATEMENT_TOO_LONG.
 */

import { StatementTooLongError } from '@edforge/finance-services'
import { useTranslation } from '@edforge/i18n'
import { cn, focusRing } from '@edforge/ui'
import type { PeriodKey } from './statement-periods'

/** The ledger lines a period holds against the PDF's cap, when they exceed it. */
export interface TooLong {
  lineCount: number
  maxLines: number
}

/**
 * Too long for one PDF: from the server's refusal for this same period, or
 * from the statement already loaded for it.
 */
export function statementTooLong(
  period: { from: string; to: string },
  download: { error: unknown; variables?: { from?: string; to?: string } },
  loadedLines: number | undefined,
  maxLines: number,
): TooLong | null {
  const refused = download.error instanceof StatementTooLongError
    && download.variables?.from === period.from
    && download.variables?.to === period.to
  if (refused) {
    const { lineCount, maxLines: serverMax } = download.error as StatementTooLongError
    return { lineCount, maxLines: serverMax }
  }
  return loadedLines !== undefined && loadedLines > maxLines ? { lineCount: loadedLines, maxLines } : null
}

export interface StatementTooLongProps extends TooLong {
  /** The shorter presets to offer, in order. */
  presets: PeriodKey[]
  onChoose: (key: PeriodKey) => void
  className?: string
}

export function StatementTooLong({ lineCount, maxLines, presets, onChoose, className }: StatementTooLongProps) {
  const { t } = useTranslation('payments')
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-wrap items-center gap-x-2 gap-y-1.5 rounded-lg bg-[rgb(var(--state-warning-bg))] px-3 py-2 text-sm text-[rgb(var(--state-warning-fg))]',
        className,
      )}
    >
      <span>{t('studentAccount.statement.tooLong', { lines: lineCount, max: maxLines })}</span>
      {presets.map((key) => (
        <button
          key={key}
          type="button"
          onClick={() => onChoose(key)}
          className={cn('rounded-md px-1.5 font-semibold underline underline-offset-2 hover:no-underline', focusRing)}
        >
          {t(`studentAccount.statementPicker.chips.${key}`)}
        </button>
      ))}
    </div>
  )
}
