/**
 * /academics: the phone overview that follows the school year (T3, with
 * T3b at `?arrange=1`; #717 plan §4 B5), or the desktop "today" overview.
 */
import { useSearch } from '@tanstack/react-router'
import { useIsPhone } from '@edforge/ui'
import { PhoneOverview } from '../components/overview/phone/PhoneOverview'
import { OverviewToday } from './OverviewToday'

export function Overview() {
  const isPhone = useIsPhone()
  const search = useSearch({ strict: false }) as { arrange?: boolean }
  return isPhone ? <PhoneOverview arranging={!!search.arrange} /> : <OverviewToday />
}

export default Overview
