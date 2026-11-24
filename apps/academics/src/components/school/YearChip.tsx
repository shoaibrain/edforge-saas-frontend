/**
 * The shared year chip with Academics' words and its violet hue. Lives in
 * each school-wide page's hero, never in the header.
 */
import { YearChip as SharedYearChip, type YearOption } from '@edforge/ui'
import { useAcademicsI18n } from '../../lib/i18n'

export function YearChip({ years, value, onChange, size = 'sm' }: { years: readonly YearOption[]; value: string; onChange: (yearId: string) => void; size?: 'sm' | 'md' }) {
  const { t } = useAcademicsI18n()
  return (
    <SharedYearChip
      years={years}
      value={value}
      onChange={onChange}
      size={size}
      hue="violet"
      labels={{
        label: t('school.year.label'),
        current: t('school.year.current'),
        closed: t('school.year.closed'),
        change: (year, state) => t('school.year.change', { year, state }),
      }}
    />
  )
}
