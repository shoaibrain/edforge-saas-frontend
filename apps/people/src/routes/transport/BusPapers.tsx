/** Reads one bus's papers and hands them up, so a page can put the bus that needs someone first. */
import { useEffect } from 'react'
import { useSchoolDocuments } from '@edforge/api-client/hooks'
import { paperLines, type PaperLine } from '../../lib/care-transport/papers'

export interface PapersRead {
  state: string
  lines: PaperLine[]
  refetch: () => void
}

export default function BusPapers({ schoolId, vehicleId, today, onRead }: { schoolId: string; vehicleId: string; today: string; onRead: (id: string, read: PapersRead) => void }) {
  const { state, data, refetch } = useSchoolDocuments(schoolId, { vehicleId })
  useEffect(() => {
    onRead(vehicleId, { state, lines: state === 'ready' ? paperLines(data?.items ?? [], today) : [], refetch })
  }, [vehicleId, state, data, today, refetch, onRead])
  return null
}
