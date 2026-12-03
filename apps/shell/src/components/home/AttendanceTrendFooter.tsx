import { Link } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'

/** Reusable footer link → the attendance view (also usable as a WidgetCard footer). */
export function AttendanceTrendFooter() {
  const { t } = useTranslation('dashboard')
  return (
    <Link
      to="/academics/$"
      params={{ _splat: 'classrooms' }}
      search={{ tab: 'attendance' }}
      className="inline-flex items-center gap-1.5 text-xs font-medium transition-opacity hover:opacity-80 text-[rgb(var(--tint-ink))]"
    >
      {t('homeV2.trend.viewAttendance')}
      <ArrowRight className="w-3 h-3" />
    </Link>
  )
}
