import { useFinanceFlag } from '@edforge/abac'
import { Overview } from './overview'
import { OverviewHome } from './overview-home'

/** `/finance`: today's overview until the new one's page switch is on. */
export function OverviewRoute() {
  return useFinanceFlag('finOverviewPage') ? <OverviewHome /> : <Overview />
}
