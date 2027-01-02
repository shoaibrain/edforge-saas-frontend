/**
 * Fallback for a permission-gated route. The gate refused: the one no-access
 * pattern under the screen's title, in the reviewed screen's words (what it
 * is for, who can help), and Back to Today. When the user's profile (and so their
 * school roles) failed to load, the gate cannot know the answer: show a retry
 * instead of telling a permitted user they are denied.
 */

import { useRouterState } from '@tanstack/react-router'
import { NoAccess } from '@edforge/ui'
import { schoolToday } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import { useShell } from '../../lib/shell-context'
import { SCREEN_TITLES, academicsScreen } from './academics-screen'
import { ProfileLoadError } from './ProfileLoadError'
import { useSchoolZone } from '../../hooks/useSchoolZone'
import { useTermName } from '../../pages/v2/today/useTermName'

export type GatedArea = 'academics' | 'finance' | 'people'

/** A reviewed screen writes the term under its title, as it does for someone let in. */
function ScreenRefusal({ screen }: { screen: string }) {
  const { t } = useTranslation('errors')
  const { activeSchoolId } = useShell()
  const { zone } = useSchoolZone()
  const term = useTermName(activeSchoolId ?? '', schoolToday(zone))
  return (
    <NoAccess
      page={t(`accessDenied.screens.${screen}.page`)}
      title={t(`accessDenied.screens.${screen}.title`)}
      who={t(`accessDenied.screens.${screen}.who`)}
      line={term ?? null}
    />
  )
}

export function AccessFallback({ area }: { area: GatedArea }) {
  const { profileLoadFailed, retryProfileLoad } = useShell()
  const { t } = useTranslation('errors')
  const pathname = useRouterState({ select: (s) => s.location.pathname })

  if (profileLoadFailed) return <ProfileLoadError onRetry={retryProfileLoad} />

  const screen = area === 'academics' ? academicsScreen(pathname) : null
  if (!screen) return <NoAccess level={1} title={t(`accessDenied.${area}`)} who={t('accessDenied.who')} />
  if (SCREEN_TITLES.has(screen)) return <ScreenRefusal screen={screen} />
  const title = t(`accessDenied.screens.${screen}.title`)
  const who = t(`accessDenied.screens.${screen}.who`)
  return (
    <div className="flex flex-col p-6 max-sm:px-4">
      <NoAccess level={1} title={title} who={who} />
    </div>
  )
}
