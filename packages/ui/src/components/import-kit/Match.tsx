import { useTranslation } from 'react-i18next'
import { cn } from '../../utils'
import { buttons } from './styles'

export interface MatchColumn {
  /** The column's heading in the file, as sent. */
  sourceColumn: string
  /** A few of its values, so the person recognises it. */
  samples: string
  /** The field it fills, in the school's words; `null` when the school has no field for it. */
  field: string | null
  onChange: () => void
}

/** Each column of the file and the field it fills. Usually saved from last time, so nothing to do. */
export function MatchColumns({ columns, className }: { columns: readonly MatchColumn[]; className?: string }) {
  const { t } = useTranslation('common')
  return (
    <ul aria-label={t('importKit.match.label')} className={cn('m-0 list-none overflow-hidden rounded-[12px] bg-[rgb(var(--background-secondary))] p-0', className)}>
      {columns.map((c, i) => (
        <li key={c.sourceColumn} className={cn('flex min-h-14 items-center gap-3 px-4 py-2', i > 0 && 'border-t-[0.5px] border-[rgb(var(--separator))]')}>
          <span className="min-w-0 flex-1">
            <span className="block text-phone-subhead leading-5 font-semibold text-[rgb(var(--text-primary))]">{c.sourceColumn}</span>
            <span className="block truncate text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{c.samples}</span>
          </span>
          <span className={cn('text-end text-phone-footnote leading-4.5', c.field ? 'text-[rgb(var(--text-primary))]' : 'text-[rgb(var(--text-tertiary))]')}>
            {c.field ?? t('importKit.match.notUsed')}
          </span>
          <button
            type="button"
            onClick={c.onChange}
            aria-label={t('importKit.match.changeFor', { column: c.sourceColumn })}
            className={cn(buttons.plain, 'min-h-8 px-2')}
          >
            {t('importKit.match.change')}
          </button>
        </li>
      ))}
    </ul>
  )
}
