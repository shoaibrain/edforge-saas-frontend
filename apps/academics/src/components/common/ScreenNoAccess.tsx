/**
 * A reviewed Academics screen refusing someone the Academics gate let in (a
 * teacher at Admit, a nurse at Classes): the same page the gate draws, in that
 * screen's words (errors: accessDenied.screens).
 */
import { useTranslation } from '@edforge/i18n'
import { NoAccess, useIsPhone } from '@edforge/ui'
import { useTermLine } from '../../hooks/useTermLine'

export type RefusingScreen = 'admit' | 'import' | 'classes' | 'leave' | 'curriculum' | 'reports'

export function ScreenNoAccess({ screen }: { screen: RefusingScreen }) {
  const { t } = useTranslation('errors')
  const term = useTermLine()
  // Admit is a task screen: on a phone its bar already names it, so the page draws no head of its own.
  const taskOnPhone = useIsPhone() && screen === 'admit'
  return (
    <NoAccess
      page={t(`accessDenied.screens.${screen}.page`)}
      title={t(`accessDenied.screens.${screen}.title`)}
      who={t(`accessDenied.screens.${screen}.who`)}
      line={taskOnPhone ? undefined : term}
    />
  )
}
