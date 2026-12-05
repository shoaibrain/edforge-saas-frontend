/**
 * /academics: on an upright phone the overview tiles (board A1, #756 §6.2);
 * on a phone on its side the overview that follows the school year (T3, with
 * T3b at `?arrange=1`; #717 plan §4 B5); otherwise the desktop "today"
 * overview.
 */
import { useSearch } from '@tanstack/react-router'
import { useIsPhone, useIsPhonePortrait } from '@edforge/ui'
import { PhoneOverview } from '../components/overview/phone/PhoneOverview'
import { PortraitOverview } from '../components/overview/phone/PortraitOverview'
import { OverviewToday } from './OverviewToday'

export function Overview() {
  const isPhone = useIsPhone()
  const portrait = useIsPhonePortrait()
  const search = useSearch({ strict: false }) as { arrange?: boolean }
  if (portrait) return <PortraitOverview />
  return isPhone ? <PhoneOverview arranging={!!search.arrange} /> : <OverviewToday />
}

export default Overview
