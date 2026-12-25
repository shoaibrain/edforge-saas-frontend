/**
 * /academics: the Academics overview. Leaders get the design's page; everyone
 * else keeps the earlier one until their view is built.
 */
import { usePersonas } from '@edforge/abac'
import { LeaderOverview } from '../components/overview-v2/LeaderOverview'
import { OverviewToday } from './OverviewToday'

const LEADERS = ['admin', 'principal', 'vice-principal']

export function Overview() {
  const personas = usePersonas()
  return personas.some((p) => LEADERS.includes(p)) ? <LeaderOverview /> : <OverviewToday />
}
