/**
 * People › Residence (/people/residence). Its views are chosen in the address:
 * the overview, or weekend passes.
 */
import { useSearch } from '@tanstack/react-router'
import OutPassesView from './out-passes'
import ResidenceOverview from './overview'

export default function ResidenceRoute() {
  const { view } = useSearch({ strict: false }) as { view?: string }
  return view === 'passes' ? <OutPassesView /> : <ResidenceOverview />
}
