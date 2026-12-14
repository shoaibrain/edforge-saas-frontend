/**
 * "Today's routine" on Today: the hostel or school day routines in effect today
 * (assembly, tiffin, study), from `GET /schools/:id/bell-schedules?kind=routine&date=`.
 * Mounted only behind acadDayRoutines; shown only when there is a block, and a
 * failed read shows nothing, since Today does not depend on it.
 */
import { GroupedList, ListRow, OverviewPanel } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { useSchoolToday } from '@edforge/date-utils'
import { useDayRoutinesOn } from '../../hooks/useDayRoutines'

export function RoutinesSection({ schoolId, phone }: { schoolId: string; phone: boolean }) {
  const { t } = useTranslation('dashboard')
  const today = useSchoolToday()
  const read = useDayRoutinesOn(schoolId, today, true)
  const blocks = (read.data ?? []).flatMap((r) => r.blocks.map((b) => ({ ...b, key: `${r.routineId}-${b.startTime}-${b.name}` })))
  if (blocks.length === 0) return null
  const title = t('todayPage.routines.title')
  const list = (
    <GroupedList>
      {blocks.map((b) => (
        <ListRow key={b.key} title={b.name} subtitle={t('todayPage.routines.time', { start: b.startTime, end: b.endTime })} />
      ))}
    </GroupedList>
  )
  if (phone) {
    return (
      <section aria-label={title} className="mt-6 flex flex-col">
        <h2 className="mb-1.5 px-8 text-phone-footnote font-semibold uppercase text-[rgb(var(--text-secondary))]">{title}</h2>
        <div className="flex flex-col px-4">{list}</div>
      </section>
    )
  }
  return <OverviewPanel title={title}>{list}</OverviewPanel>
}
