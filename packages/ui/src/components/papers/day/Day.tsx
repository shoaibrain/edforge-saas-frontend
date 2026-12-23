import type { CSSProperties, ReactNode } from 'react'
import type { AvatarKind } from '../../../avatar'
import { cn } from '../../../utils'
import { Avatar } from '../../Avatar'
import { useDayDevice, type DayDevice } from './device'

/** Someone shown by their face: their photo, else their generated picture (seeded by their id), else their initials. */
export interface DayPerson {
  name: string
  photoUrl?: string | null
  personId?: string | null
}

function Face({ person, kind }: { person: DayPerson; kind: AvatarKind }) {
  return <Avatar className="ef-av" name={person.name} photoUrl={person.photoUrl} personId={person.personId} personKind={kind} decorative data-clarity-mask="true" />
}

/** "Ethan Carter" → "Ethan C.", as a seat or a board writes a name. */
export function shortName(name: string): string {
  const w = name.trim().split(/\s+/)
  return w.length > 1 ? `${w[0]} ${Array.from(w[w.length - 1])[0]}.` : (w[0] ?? '')
}

export interface SeatsProps {
  people: DayPerson[]
  /** What the group is, for a screen reader. */
  label: string
  kind?: AvatarKind
  /** Seats are buttons, pressed to mark someone, as on the day itself. */
  tap?: boolean
  /** Which seats are pressed, by personId or name. */
  pressed?: ReadonlySet<string>
  onPress?: (person: DayPerson) => void
  /** The board look: everyone grey until pressed, the pressed ringed. */
  board?: boolean
  device?: DayDevice
}

/** People as faces in seats (kit EdDay.seats). */
export function Seats({ people, label, kind = 'student', tap, pressed, onPress, board, device }: SeatsProps) {
  const d = useDayDevice()
  const at = device ?? d
  return (
    <div className={cn('ed-seats', board && 'board', at)} role="group" aria-label={label} data-clarity-mask="true">
      {people.map((p) => {
        const id = p.personId ?? p.name
        const body = (
          <>
            <Face person={p} kind={kind} />
            <span>{shortName(p.name)}</span>
          </>
        )
        return tap ? (
          <button key={id} type="button" data-seat aria-pressed={pressed?.has(id) ?? false} aria-label={p.name} onClick={() => onPress?.(p)}>
            {body}
          </button>
        ) : (
          <div key={id}>{body}</div>
        )
      })}
    </div>
  )
}

export interface HourRow {
  time: string
  what: ReactNode
  where?: ReactNode
  /** A quiet hour: break, lunch, free. */
  idle?: boolean
}

export interface HoursProps {
  id: string
  title: ReactNode
  sub?: ReactNode
  rows: HourRow[]
}

/** Someone's own day, hour by hour (kit EdDay.hours). An empty time belongs to the line above. */
export function Hours({ id, title, sub, rows }: HoursProps) {
  return (
    <section className="ed-hours" aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      {sub ? <p>{sub}</p> : null}
      <ol>
        {rows.map((r, i) => (
          <li key={i} className={r.idle ? 'idle' : undefined}>
            <time>{r.time}</time>
            <span>
              <b>{r.what}</b>
              {r.where ? <small>{r.where}</small> : null}
            </span>
          </li>
        ))}
      </ol>
    </section>
  )
}

export interface LineRow {
  key?: string
  person?: DayPerson
  name: ReactNode
  line: ReactNode
  end?: ReactNode
  after?: ReactNode
}

/** People or things in lines, on the page itself (kit EdDay.lines). kind none draws no face. */
export function Lines({ rows, kind = 'student' }: { rows: LineRow[]; kind?: AvatarKind | 'none' }) {
  return (
    <ul className="ed-lines" data-clarity-mask="true">
      {rows.map((r, i) => (
        <li key={r.key ?? i}>
          {kind !== 'none' && r.person ? <Face person={r.person} kind={kind} /> : null}
          <span className="tx">
            <b>{r.name}</b>
            <small>{r.line}</small>
          </span>
          {r.end ? <span className="end">{r.end}</span> : null}
          {r.after}
        </li>
      ))}
    </ul>
  )
}

export interface Stop {
  time: string
  name: ReactNode
  note?: ReactNode
}

/** A route's stops in order, joined by a line, the last one filled (kit .ed-stops). */
export function Stops({ stops, label }: { stops: Stop[]; label?: string }) {
  return (
    <ol className="ed-stops" aria-label={label}>
      {stops.map((s, i) => (
        <li key={i}>
          <time>{s.time}</time>
          <i aria-hidden="true" />
          <b>{s.name}</b>
          {s.note ? <span>{s.note}</span> : <span />}
        </li>
      ))}
    </ol>
  )
}

/** One homeroom on the board or the strip. */
export interface DayClass {
  /** "8 B" */
  name: string
  /** The grade it sits under: "8". */
  grade: string
  teacher: DayPerson
  /** Under the face: a count, or what is missing. */
  line?: ReactNode
  /** Said aloud after the name on the strip. */
  spoken?: string
  /** Something is missing: inked. */
  out?: boolean
  /** The reader's own class: ringed. */
  mine?: boolean
}

function byGrade(classes: DayClass[]): DayClass[][] {
  const order: string[] = []
  const g = new Map<string, DayClass[]>()
  for (const c of classes) {
    if (!g.has(c.grade)) {
      g.set(c.grade, [])
      order.push(c.grade)
    }
    g.get(c.grade)!.push(c)
  }
  return order.map((k) => g.get(k)!)
}

export interface BoardProps {
  classes: DayClass[]
  label: string
  /** The classes arrive once, in order. */
  fill?: boolean
  device?: DayDevice
}

/** The school as its classes: one column a grade, a face for each homeroom (kit EdDay.board). */
export function Board({ classes, label, fill, device }: BoardProps) {
  const d = useDayDevice()
  let i = 0
  return (
    <div className={cn('ed-board', fill && 'fill', device ?? d)} role="list" aria-label={label}>
      {byGrade(classes).map((col) => (
        <div key={col[0]!.grade} role="presentation">
          {col.map((c) => (
            <div key={c.name} role="listitem" style={{ '--i': i++ } as CSSProperties} className={cn(c.out && 'out', c.mine && 'mine') || undefined}>
              <Face person={c.teacher} kind="staff" />
              <b>{c.name}</b>
              <small>{c.line ?? '\u00a0'}</small>
              <span className="sr-only"> {c.teacher.name}</span>
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}

/** The same classes with no faces, one column a grade, only the exceptions inked (kit EdDay.strip). */
export function Strip({ classes, label, device }: Omit<BoardProps, 'fill'>) {
  const d = useDayDevice()
  return (
    <div className={cn('ed-strip', device ?? d)} role="list" aria-label={label}>
      {byGrade(classes).map((col) => (
        <div key={col[0]!.grade} role="presentation">
          {col.map((c) => (
            <span key={c.name} role="listitem" className={cn(c.out && 'out', c.mine && 'mine') || undefined}>
              {c.name.replace(' ', '')}
              <span className="sr-only">
                {' '}
                {c.teacher.name}
                {c.spoken ? `, ${c.spoken}` : ''}
              </span>
            </span>
          ))}
        </div>
      ))}
    </div>
  )
}
