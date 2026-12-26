import { useSearch } from '@tanstack/react-router'
import GateRoute from './gate'
import TripsRoute from './trips'

/** Trips today, and its gate view: the design draws boarding as a view of this place, not an address of its own. */
export default function TransportOfficeRoute() {
  const { view } = useSearch({ strict: false }) as { view?: string }
  return view === 'gate' ? <GateRoute /> : <TripsRoute />
}
