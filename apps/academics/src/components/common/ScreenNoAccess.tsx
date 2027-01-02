/**
 * A reviewed Academics screen refusing someone the Academics gate let in (a
 * teacher at Admit, a nurse at Classes): the same page the gate draws, in that
 * screen's words (errors: accessDenied.screens).
 */
import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { NoAccess } from '@edforge/ui'
import { useTermLine } from '../../hooks/useTermLine'
import { TaskRefusal } from './TaskRefusal'

export type RefusingScreen = 'admit' | 'import' | 'classes' | 'leave' | 'curriculum' | 'reports'

function ListScreen({ screen }: { screen: RefusingScreen }) {
  const { t } = useTranslation('errors')
  const term = useTermLine()
  return (
    <NoAccess
      page={t(`accessDenied.screens.${screen}.page`)}
      title={t(`accessDenied.screens.${screen}.title`)}
      who={t(`accessDenied.screens.${screen}.who`)}
      line={term}
    />
  )
}

function AdmitScreen() {
  const { t } = useTranslation('errors')
  const navigate = useNavigate()
  return (
    <TaskRefusal
      page={t('accessDenied.screens.admit.page')}
      title={t('accessDenied.screens.admit.title')}
      who={t('accessDenied.screens.admit.who')}
      leave={t('common:actions.cancel', { defaultValue: 'Cancel' })}
      onLeave={() => void navigate({ to: '/students' })}
    />
  )
}

export function ScreenNoAccess({ screen }: { screen: RefusingScreen }) {
  return screen === 'admit' ? <AdmitScreen /> : <ListScreen screen={screen} />
}
