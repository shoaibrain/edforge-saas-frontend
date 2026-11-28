import { CalendarOff, PencilLine, Star } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { TERM_CLASSES } from './calendar-model'
import type { CalendarTerm } from './types'

/** The key: each colour and icon beside the words it stands for. */
export function CalendarLegend({ terms }: { terms: CalendarTerm[] }) {
  const { t } = useTranslation('settings')
  return (
    <ul
      aria-label={t('calendar.legend.label')}
      className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[rgb(var(--text-secondary))]"
    >
      {terms.map((term) => (
        <li key={term.id} className="flex items-center gap-1.5">
          <span aria-hidden="true" className={`h-2 w-4 rounded-full ${TERM_CLASSES[term.color].band}`} />
          {term.name}
        </li>
      ))}
      <li className="flex items-center gap-1.5">
        <span
          aria-hidden="true"
          className="flex h-4 w-4 items-center justify-center rounded-full bg-[rgb(var(--crayon-teal))]"
        />
        {t('calendar.today')}
      </li>
      <li className="flex items-center gap-1.5">
        <CalendarOff aria-hidden="true" className="h-3.5 w-3.5 text-[rgb(var(--crayon-gold-ink))]" />
        {t('calendar.legend.holiday')}
      </li>
      <li className="flex items-center gap-1.5">
        <Star aria-hidden="true" className="h-3.5 w-3.5 text-[rgb(var(--crayon-blue-ink))]" />
        {t('calendar.legend.event')}
      </li>
      <li className="flex items-center gap-1.5">
        <PencilLine aria-hidden="true" className="h-3.5 w-3.5 text-[rgb(var(--text-secondary))]" />
        {t('calendar.legend.exam')}
      </li>
    </ul>
  )
}
