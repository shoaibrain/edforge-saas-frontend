import type { DocStatus } from './types'

/** One phrase, only when someone has to act. */
export function Status({ status }: { status?: DocStatus }) {
  if (!status) return null
  const tone = status.tone === 'warning' ? ' w' : status.tone === 'danger' ? ' x' : status.tone === 'go' ? ' go' : ''
  return <span className={`ed-status${tone}`}>{status.text}</span>
}

export interface DetailsProps {
  name: string
  line?: string
  status?: DocStatus
}

/** The name and its one line. */
export function Details({ name, line, status }: DetailsProps) {
  return (
    <span className="ed-cap">
      {/* The space keeps the name and its line two words when the row is read out. */}
      <b>{name}</b>{' '}
      {line ? <small>{line}</small> : null}
      <Status status={status} />
    </span>
  )
}
