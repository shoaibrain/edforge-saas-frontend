/**
 * The school's own page before anything has been brought: each of its files,
 * drawn blank, beside what it fills (onboarding ob.js `firstPage`).
 */
import { Preview, ratioOf } from '@edforge/ui'

const ROWS = [
  ['handbook', 'Name, logo and grades', 'Handbook'],
  ['students', 'Students and classes', 'Student list'],
  ['timetable', 'The school day', 'Timetable'],
  ['staff', 'Staff', 'Staff list'],
  ['year', 'Terms and days off', 'School calendar'],
  ['tuition', 'Fees', 'Tuition sheet'],
] as const

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 3)
    .map((w) => w[0])
    .join('')
    .toUpperCase()

export function FirstPage({ name }: { name: string }) {
  const typed = name.trim()
  return (
    <figure className="ob-first" role="group" aria-label="Your school’s page and the files that fill it">
      <div className="ob-first-head">
        <span className="ob-first-mono" aria-hidden="true">
          {initials(typed)}
        </span>
        {/* Stands where the name will go, so it is not read out as one. */}
        {typed ? <b>{typed}</b> : <b className="ghost" aria-hidden="true">Your school</b>}
      </div>
      <div className="ob-first-rows">
        {ROWS.map(([kind, fills, file]) => (
          <div key={kind} className="ob-first-row">
            <span className="ob-first-doc" aria-hidden="true">
              <Preview kind={kind} face={{ is: 'blank' }} size={ratioOf(kind) > 1 ? { w: 60 } : { h: 54 }} />
            </span>
            <span>
              <b>{fills}</b>
              <small>{file}</small>
            </span>
          </div>
        ))}
      </div>
    </figure>
  )
}
