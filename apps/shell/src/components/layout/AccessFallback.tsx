/**
 * Fallback for a permission-gated route. The gate refused: the one no-access
 * pattern under the screen's title, in the reviewed screen's words (what it
 * is for, who can help), and Back to Today. When the user's profile (and so their
 * school roles) failed to load, the gate cannot know the answer: show a retry
 * instead of telling a permitted user they are denied.
 */

import { useRouterState } from '@tanstack/react-router'
import { RefreshCw } from 'lucide-react'
import { Button, ErrorState, NoAccess } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { useShell } from '../../lib/shell-context'
import { SCREEN_TITLES, academicsScreen } from './academics-screen'

export type GatedArea = 'academics' | 'finance' | 'people'

export function AccessFallback({ area }: { area: GatedArea }) {
  const { profileLoadFailed, retryProfileLoad } = useShell()
  const { t } = useTranslation('errors')
  const pathname = useRouterState({ select: (s) => s.location.pathname })

  if (profileLoadFailed) {
    return (
      <div className="px-4 py-6 sm:px-6">
        <ErrorState
          size="page"
          title={t('profileLoad.title')}
          description={t('profileLoad.description')}
          action={
            <Button variant="secondary" onClick={retryProfileLoad}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              {t('profileLoad.retry')}
            </Button>
          }
        />
      </div>
    )
  }

  const screen = area === 'academics' ? academicsScreen(pathname) : null
  if (!screen) return <NoAccess level={1} title={t(`accessDenied.${area}`)} who={t('accessDenied.who')} />
  const title = t(`accessDenied.screens.${screen}.title`)
  const who = t(`accessDenied.screens.${screen}.who`)
  if (SCREEN_TITLES.has(screen)) return <NoAccess page={t(`accessDenied.screens.${screen}.page`)} title={title} who={who} />
  return (
    <div className="flex flex-col p-6 max-sm:px-4">
      <NoAccess level={1} title={title} who={who} />
    </div>
  )
}
