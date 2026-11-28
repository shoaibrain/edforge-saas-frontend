import { useTranslation } from '@edforge/i18n'
import { InlineAlert } from '@edforge/ui'
import { useShell } from '@/lib/shell-context'

/**
 * Opening the first school year locks currency, time zone, calendar and week
 * for every school, for good (rule 1). While the workspace is still unlocked,
 * the confirmation names the values it will freeze.
 */
export function FirstYearFreezeNote() {
  const { t } = useTranslation('settings')
  const { workspaceIsLocked, workspaceSettings } = useShell()
  if (workspaceIsLocked || !workspaceSettings) return null
  const calendar = workspaceSettings.defaultCalendarSystem === 'gregorian' ? 'gregorian' : 'bikram_sambat'
  return (
    <InlineAlert variant="warning" title={t('schoolProfile.firstYear.title')}>
      <span className="block">{t('schoolProfile.firstYear.body')}</span>
      <span className="mt-1.5 block font-semibold">
        {[
          workspaceSettings.defaultCurrency,
          workspaceSettings.defaultTimezone,
          t(`workspace.page.calendars.${calendar}`),
          t(`workspace.page.weeks.${workspaceSettings.defaultWeekStartsOn === 'monday' ? 'monday' : 'sunday'}`),
        ].join(' · ')}
      </span>
    </InlineAlert>
  )
}
