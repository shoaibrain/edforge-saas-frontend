/**
 * The visible page title of Today on a tablet or desktop (S7-08, #902; P-4
 * board 1). Phones render PhoneToday, which titles itself. The greeting and
 * date stay in the top bar, so the head holds just the place's name.
 */
import { PageHero } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'

export function HomeTitle() {
  const { t } = useTranslation('nav')
  return <PageHero variant="page" title={t('phoneTabs.today')} className="pb-0 md:pb-0" />
}
