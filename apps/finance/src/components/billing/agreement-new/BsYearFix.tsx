/**
 * A Bikram Sambat year typed into an AD date field reads as AD 2070 or later
 * and is refused; this offers the AD date it most likely meant.
 */
import { Button } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { bsToGregorian } from '@edforge/date-utils'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { formatDateAd } from '../../../utils/format-date'

export function BsYearFix({ iso, onUse }: { iso: string; onUse: (ad: string) => void }) {
  const { t } = useTranslation('payments')
  const settings = useFinanceSettings()
  let ad: string | null = null
  try {
    const [y, m, d] = iso.split('-').map(Number)
    ad = bsToGregorian(y, m, d).slice(0, 10)
  } catch {
    ad = null
  }
  if (!ad) return null
  return (
    <Button type="button" size="sm" variant="outline" className="mt-1.5" onClick={() => onUse(ad!)}>
      {t('agreement.form.term.useAd', { ad: formatDateAd(ad, settings), bs: iso.replace(/-/g, '/') })}
    </Button>
  )
}
