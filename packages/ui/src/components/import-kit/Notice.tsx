import type { ReactNode } from 'react'
import { CircleCheck, Clock, TriangleAlert, type LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn } from '../../utils'
import { useImportNumber } from './number'
import { buttons } from './styles'

const ICONS: Record<'done' | 'warning' | 'waiting', LucideIcon> = {
  done: CircleCheck,
  warning: TriangleAlert,
  waiting: Clock,
}

export interface ImportNoticeProps {
  /** `neutral` for news ("Same columns as your import of 2 Poush"), `warning` for what stops or changes the import. */
  tone: 'neutral' | 'warning'
  icon?: keyof typeof ICONS
  children: ReactNode
  action?: { label: string; onSelect: () => void }
  className?: string
}

/** One line that says what happened and what to do; never a decorative banner. */
export function ImportNotice({ tone, icon, children, action, className }: ImportNoticeProps) {
  const Icon = ICONS[icon ?? (tone === 'warning' ? 'warning' : 'done')]
  return (
    <div
      role={tone === 'warning' ? 'alert' : 'status'}
      className={cn(
        'flex items-start gap-3 rounded-[12px] px-3.5 py-3 text-sm leading-5',
        tone === 'warning'
          ? 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]'
          : 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-primary))]',
        className,
      )}
    >
      <Icon aria-hidden="true" strokeWidth={1.75} className="mt-px h-4.5 w-4.5 shrink-0" />
      <span className="flex-1">{children}</span>
      {action && (
        <button
          type="button"
          onClick={action.onSelect}
          className="min-h-8 shrink-0 rounded-[12px] px-4 text-sm font-semibold text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-secondary)/0.6)]"
        >
          {action.label}
        </button>
      )}
    </div>
  )
}

/** "students-2083.xlsx · 412 rows". */
/** `kept`: the original file is kept as it came (import design: the original is never changed), said beside its name. */
export function ImportFileFacts({
  fileName,
  rowCount,
  tabCount,
  kept,
  className,
}: {
  fileName: string
  rowCount?: number
  tabCount?: number
  kept?: boolean
  className?: string
}) {
  const { t } = useTranslation('common')
  const n = useImportNumber()
  const bold = 'font-semibold text-[rgb(var(--text-primary))]'
  return (
    <p className={cn('m-0 text-sm leading-5.5 text-[rgb(var(--text-secondary))] tabular-nums', className)}>
      <b className={bold}>{fileName}</b>
      {kept && <> · {t('importKit.keptAsSent')}</>}
      {rowCount != null && (
        <>
          {' · '}
          <b className={bold}>{n(rowCount)}</b> {t('importKit.rowsWord', { count: rowCount })}
        </>
      )}
      {tabCount != null && (
        <>
          {' · '}
          <b className={bold}>{n(tabCount)}</b> {t('importKit.tabsWord', { count: tabCount })}
        </>
      )}
    </p>
  )
}

/** Two ways on when the import is unsure what it was given ("Import staff instead", "It is students, carry on"): the first gray, the rest plain. */
export function ImportChoices({ choices, className }: { choices: readonly { label: string; onSelect: () => void }[]; className?: string }) {
  return (
    <div className={cn('flex flex-wrap gap-2', className)}>
      {choices.map((c, i) => (
        <button key={c.label} type="button" className={i === 0 ? buttons.gray : buttons.plain} onClick={c.onSelect}>
          {c.label}
        </button>
      ))}
    </div>
  )
}
