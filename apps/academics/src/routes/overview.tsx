/**
 * /academics — route-level switch (wave-4 plan §10): the "today" Overview
 * while `acadOverviewToday` is on, the legacy dashboard unchanged while off.
 */
import { useAcadFlag } from '@edforge/abac'
import { Overview as LegacyOverview } from './legacy/Overview'
import { OverviewToday } from './OverviewToday'

export function Overview() {
  return useAcadFlag('acadOverviewToday') ? <OverviewToday /> : <LegacyOverview />
}

export default Overview
