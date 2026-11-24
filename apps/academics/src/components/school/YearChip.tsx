/**
 * The shared year chip with Academics' words and its violet hue. Lives in
 * each school-wide page's hero, never in the header.
 */
import { YearChip as SharedYearChip, type YearOption } from '@edforge/ui'
import type { AcademicYearForLabel } from '@edforge/date-utils'
import { useAcademicsI18n } from '../../lib/i18n'
import { useYearLabel } from '../../hooks/useYearLabel'

type YearChoice = YearOption & Pick<AcademicYearForLabel, 'startDate' | 'endDate'>

export function YearChip({ years, value, onChange, size = 'sm' }: { years: readonly YearChoice[]; value: string; onChange: (yearId: string) => void; size?: 'sm' | 'md' }) {
  const { t } = useAcademicsI18n()
  const yearLabel = useYearLabel()
  return (
    <SharedYearChip
      years={years.map((y) => ({ yearId: y.yearId, name: yearLabel(y), isCurrent: y.isCurrent, span: y.span }))}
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
