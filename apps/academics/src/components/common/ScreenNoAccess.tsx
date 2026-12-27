/**
 * A reviewed Academics screen refusing someone the Academics gate let in (a
 * teacher at Admit, a nurse at Classes): the same page the gate draws, in that
 * screen's words (errors: accessDenied.screens).
 */
import { useTranslation } from '@edforge/i18n'
import { NoAccess } from '@edforge/ui'

export type RefusingScreen = 'admit' | 'import' | 'classes' | 'leave' | 'curriculum' | 'reports'

export function ScreenNoAccess({ screen }: { screen: RefusingScreen }) {
  const { t } = useTranslation('errors')
  return (
    <NoAccess
      page={t(`accessDenied.screens.${screen}.page`)}
      title={t(`accessDenied.screens.${screen}.title`)}
      who={t(`accessDenied.screens.${screen}.who`)}
    />
  )
}
