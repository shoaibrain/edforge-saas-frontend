/**
 * The visible page title of a student's Home on a tablet or desktop (S7-08,
 * #902; P-4 board 1). Staff Today has its own head (TodayFrame).
 */
import { PageHero } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'

export function HomeTitle() {
  const { t } = useTranslation('nav')
  return <PageHero variant="page" title={t('phoneTabs.today')} className="pb-0 md:pb-0" />
}
