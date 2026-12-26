/**
 * A v2 place's title and its one line under it (kit/shell.css .ph), drawn by
 * the page until the frame's top bar draws it. On a phone the bar already
 * draws the title and the school, so the page adds only its line.
 */
import { useContext, type ReactNode } from 'react'
import { cn, useIsPhone } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { SettingsUnreadable } from '@/lib/settings-unreadable'
import { InstallRow } from '@/components/layout/InstallRow'
import { SchoolLine } from '@/components/layout/SchoolLine'
import { useSchoolChoices } from '../../hooks/useSchoolChoices'
import { useTouchWide } from '@/hooks/useTouchWide'

/** `today`: this is Today, where the ask to add EdForge to the Home Screen sits. */
/** `dated`: the line under the title names the school's day. */
export function PageTitle({ title, line, today, dated = today }: { title: ReactNode; line?: ReactNode; today?: boolean; dated?: boolean }) {
  const { t } = useTranslation('portal')
  const unread = useContext(SettingsUnreadable)
  // The page's date and times are the device's when the settings can't be read, so it says so.
  const notice = dated && unread ? <p role="status" className="mb-5 mt-0 text-sm leading-5 text-state-warning-fg">{t('settingsUnread')}</p> : null
  const ask = (
    <>
      {notice}
      {today && <InstallRow className="mb-5" />}
    </>
  )
  const phone = useIsPhone()
  const tablet = useTouchWide()
  const { schools, isLoading } = useSchoolChoices()
  // With one school no school line stands above, so the line takes its own space (kit .lsub under .ltitle).
  const alone = !isLoading && schools.length < 2
  if (phone) {
    return (
      <>
        {line && <p className={cn('text-phone-subhead leading-5.5 text-text-secondary', alone ? 'mb-4 mt-2.5' : 'mb-3 mt-0')}>{line}</p>}
        {ask}
      </>
    )
  }
  return (
    <>
      <div className="pb-5 pt-2">
        <h1
          className={
            /* allow-arbitrary-spacing: the page title until the frame's top bar draws it, kit/shell.css .ph h1 (30px; 24px on iPad) */
            'ef-display m-0 text-[30px] leading-9 touch:text-2xl touch:leading-7.5'
          }
        >
          {title}
        </h1>
        {tablet && <SchoolLine />}
        {line && <p className="mb-0 mt-1 text-sm leading-5 text-text-secondary">{line}</p>}
      </div>
      {ask}
    </>
  )
}
