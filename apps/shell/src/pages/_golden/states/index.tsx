/**
 * Golden page for the page states (S1 forms and page states). `?state=` picks
 * one state, drawn as the locked kit draws it on Settings, School day (Alder
 * Ridge School); with no state every one shows in turn.
 */
import { useState } from 'react'
import {
  EmptyLine,
  EmptyState,
  ErrorState,
  NoAccess,
  OfflineBanner,
  OfflineLine,
  ReadOnlyLine,
  SaveBar,
  SaveBarRoom,
  SkeletonRows,
  type SaveBarState,
} from '@edforge/ui'

const STATES = ['loading', 'error', 'block-error', 'offline', 'offline-line', 'empty', 'empty-line', 'no-access', 'read-only', 'changed', 'saving', 'save-error', 'blocked'] as const
type State = (typeof STATES)[number]

const BAR: Partial<Record<State, SaveBarState>> = { changed: 'changed', saving: 'saving', 'save-error': 'error', blocked: 'changed' }

function Piece({ state }: { state: State }) {
  switch (state) {
    case 'loading':
      return <SkeletonRows rows={3} kind="today" lead="tile" />
    case 'error':
      return <ErrorState title="Couldn't load school day" onRetry={() => undefined} />
    case 'block-error':
      return <ErrorState size="inline" title="Couldn't load the late list. The rest of Today is up to date." onRetry={() => undefined} />
    case 'offline':
      return <OfflineBanner offline message="No internet. Showing what was here at 10:40 AM. Changes wait on this device and send by themselves." />
    case 'offline-line':
      return <OfflineLine asOf="9:40 AM" offline />
    case 'empty':
      return <EmptyState title="No events this week" description="Events you add show here for everyone they're for." />
    case 'empty-line':
      return <EmptyLine action={{ label: 'Clear filters', onClick: () => undefined }}>No students match Grade 9 and Late.</EmptyLine>
    case 'no-access':
      return <NoAccess />
    case 'read-only':
      return <ReadOnlyLine>An organization admin changes these. Ask Rachel Bennett.</ReadOnlyLine>
    default:
      return null
  }
}

export default function StatesGolden() {
  const chosen = new URLSearchParams(window.location.search).get('state') as State | null
  const [saved, setSaved] = useState(false)
  const shown = chosen && STATES.includes(chosen) ? [chosen] : STATES.filter((s) => !BAR[s])
  const bar = chosen ? BAR[chosen] : undefined
  return (
    <div className="flex flex-col gap-6 p-6 max-sm:p-4">
      {shown.map((s) => (
        <Piece key={s} state={s} />
      ))}
      {bar && (
        <>
          <SaveBar
            state={saved ? 'saved' : bar}
            summary="A student is late after 9:45 AM"
            detail="Teachers see it from tomorrow morning"
            action="Save 1 change"
            busyLabel="Saving"
            error={{ what: "Couldn't save the school day.", rest: 'Nothing was saved.' }}
            blocked={chosen === 'blocked' ? 'Choose when a student counts as late to save.' : undefined}
            onAction={() => setSaved(true)}
          />
          <SaveBarRoom />
        </>
      )}
    </div>
  )
}
