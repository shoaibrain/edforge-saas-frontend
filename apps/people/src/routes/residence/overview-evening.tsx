/**
 * The parts of the Care page (design: people/residence/residence-overview) that
 * no read answers yet: the after-school programs, the evening line's fixed
 * times, the nurse's note and the day's incidents. Only the sample school
 * draws them, so no school is told something EdForge doesn't know.
 */
import { Avatar, RecordRow } from '@edforge/ui'

const START = 16
const END = 21.5
const NOW = 20.17
const at = (hour: number) => `${((Math.min(Math.max(hour, START), END) - START) / (END - START)) * 100}%`

const PROGRAMS = [
  { name: 'Butterfly room', staff: 'Karen Turner', time: '5:40', hour: 17.67, found: 'all 11 collected' },
  { name: 'Homework club', staff: 'Laura Brooks', time: '5:30', hour: 17.5, found: '28 collected, 2 walked home' },
]

const MARKS = [
  { hour: START, label: 'After-school care', time: '4:00' },
  { hour: 17.67, label: 'Last pick-up', time: '5:40', wide: true },
  { hour: 20, label: 'Attendance', time: '8:00', wide: true },
  { hour: END, label: 'Lights out', time: '9:30' },
]

export interface EveningDot {
  key: string
  name: string
  hour: number
  done: boolean
}

/** The evening as one line, with each program and residence attendance placed on it. */
export function EveningLine({ residences }: { residences: readonly EveningDot[] }) {
  const dots = [...PROGRAMS.map((p) => ({ key: p.name, name: p.name, hour: p.hour, done: true })), ...residences]
  return (
    <div role="img" aria-label="Today from 4:00 PM: after-school care opens, the last child is collected at 5:40 PM, attendance from 8 PM, lights out 9:30 PM. Now 8:10 PM." className="pb-11 pl-2 pr-7 pt-7">
      <div className="relative h-1 rounded-full bg-background-tertiary">
        <span className="absolute inset-y-0 left-0 rounded-full bg-text-primary/28" style={{ width: at(NOW) }} />
        {MARKS.map((m) => (
          <span
            key={m.label}
            className={`absolute top-3 flex flex-col whitespace-nowrap ${m.hour === START ? 'items-start' : m.hour === END ? '-translate-x-full items-end' : '-translate-x-1/2 items-center'} ${m.wide ? 'phone:hidden' : ''}`}
            style={{ left: at(m.hour) }}
          >
            <span aria-hidden="true" className={`absolute -top-3.5 h-2 w-px bg-separator ${m.hour === START ? 'left-0' : m.hour === END ? 'right-0' : 'left-1/2'}`} />
            <b className="text-phone-footnote font-semibold leading-5.5 text-text-primary">{m.label}</b>
            <small className="text-xs leading-5.5 tabular-nums text-text-secondary">{m.time}</small>
          </span>
        ))}
        {dots.map((d) => (
          <span
            key={d.key}
            title={d.name}
            className={`absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-solid ${d.done ? 'border-background-secondary bg-text-primary ring-1 ring-text-primary' : 'border-dashed border-text-secondary bg-background-secondary'}`}
            style={{ left: at(d.hour) }}
          />
        ))}
        <span className="absolute -top-6.5 -translate-x-1/2" style={{ left: at(NOW) }}>
          <small className="whitespace-nowrap text-xs font-semibold leading-5.5 text-tint-ink">Now 8:10</small>
          <span className="absolute left-1/2 top-4.5 h-4.5 w-0.5 -translate-x-1/2 rounded-full bg-tint" />
        </span>
      </div>
    </div>
  )
}

/** A time and a word about it, in the column every row on this page starts with. */
export function When({ time, word, open }: { time?: string; word?: string; open?: boolean }) {
  return (
    <span className={`w-14 shrink-0 tabular-nums ${open ? 'text-state-warning-fg' : ''}`}>
      {time && <b className="block text-phone-body font-semibold leading-5.5">{time}</b>}
      {word && <small className={`block text-xs leading-4 ${open ? '' : 'text-text-secondary'}`}>{word}</small>}
    </span>
  )
}

// Drawn as links; their pages don't exist yet, so the sample school stays where it is.
const stay = () => undefined

export function ProgramRows() {
  return PROGRAMS.map((p) => (
    <RecordRow key={p.name} lead={<When time={p.time} word="closed" />} title={p.name} sub={<span data-clarity-mask="true">{`${p.staff} · ${p.found}`}</span>} href="/people/residence" onPress={stay} />
  ))
}

/** The last shift's note sits under who is on duty, then the day's incidents. */
export function ShiftRows({ warden }: { warden: boolean }) {
  return (
    <>
      <RecordRow
        lead={<Avatar decorative name="Grace Holloway" size="md" />}
        title={<span className="block text-sm font-normal leading-4.5 text-text-secondary phone:text-phone-footnote">Note from Grace Holloway, the nurse, at 6:10 PM</span>}
        sub={<span className="block text-phone-subhead leading-5.5 text-text-primary" data-clarity-mask="true">{warden ? '“Sophia Webb is in the health room with a fever. Acetaminophen at 10 PM, the dose is in her order.”' : 'Sophia Webb is in the health room for the night. The note is for the residence staff.'}</span>}
        href="/people/residence" onPress={stay}
      />
      <RecordRow
        lead={<When time="4:40" word="PM" />}
        title="1 incident today"
        sub={<span data-clarity-mask="true">Anna Carter in after-school care · her mother has read it</span>}
        href="/people/residence" onPress={stay}
      />
    </>
  )
}
