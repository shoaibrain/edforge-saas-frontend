import { forwardRef } from 'react'
import { ratioOf } from './kinds'
import { Details, Status } from './Details'
import type { DocStatus, Face } from './types'
import { Preview } from './Preview'

export interface RowProps {
  kind: string
  face: Face
  name: string
  line?: string
  /** The date or amount that tells rows apart. */
  end?: string
  status?: DocStatus
  /** A small picture, only when it is asked for: a row never decorates. */
  pic?: boolean
  onOpen?(): void
  /** Adds one where there is nothing yet. */
  onAdd?(): void
  /** The row of a record that is only read: shown, but nothing to press (as a still Tile is). */
  still?: boolean
}

/** The same document in a list, a message or a search result. */
export const Row = forwardRef<HTMLButtonElement, RowProps>(function Row({ kind, face, name, line, end, status, pic, onOpen, onAdd, still }, ref) {
  return (
    <button ref={ref} type="button" className={`ed-line${face.is === 'blank' ? ' is-blank' : ''}`} data-kind={kind} disabled={still} onClick={face.is === 'blank' ? onAdd : onOpen}>
      {pic ? (
        <span className="ed-win">
          <Preview kind={kind} face={face} size={ratioOf(kind) > 1 ? { w: 52 } : { h: 44 }} />
        </span>
      ) : null}
      <Details name={name} line={line} />
      {end ? <span className="end">{end}</span> : null}
      <Status status={status} />
    </button>
  )
})
