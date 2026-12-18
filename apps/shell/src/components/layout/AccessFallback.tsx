/**
 * Fallback for a permission-gated route. The gate refused: the one no-access
 * pattern, naming the area, who can grant it and one way back (a student or a
 * parent goes back to their portal). When the user's profile (and so their
 * school roles) failed to load, the gate cannot know the answer: show a retry
 * instead of telling a permitted user they are denied.
 */

import { RefreshCw } from 'lucide-react'
import { Button, ErrorState, NoAccess } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { useShell } from '../../lib/shell-context'
import { useAuthStore } from '../../stores/auth.store'
import { useAppStore } from '../../stores/app.store'

export type GatedArea = 'academics' | 'finance' | 'people'

export function AccessFallback({ area }: { area: GatedArea }) {
  const { profileLoadFailed, retryProfileLoad } = useShell()
  const { t } = useTranslation('errors')
  const user = useAuthStore((s) => s.user)
  const activeSchoolId = useAppStore((s) => s.activeSchoolId)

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

  const role = activeSchoolId ? user?.assignments?.[activeSchoolId] : null
  const back =
    role === 'Student'
      ? { href: '/student-portal/grades', label: t('accessDenied.backMyPortal') }
      : role === 'Parent'
        ? { href: '/parent-portal', label: t('accessDenied.backFamilyPortal') }
        : undefined

  return <NoAccess title={t(`accessDenied.${area}`)} who={t('accessDenied.who')} back={back} />
}
