/**
 * The day the money was paid, today unless changed, and a note kept with the
 * payment. Quiet until asked for: most payments need neither.
 */
import { useEffect, useRef, useState } from 'react'
import { Calendar, ChevronDown } from 'lucide-react'
import { DateInput } from '@edforge/ui'
import { useFinanceSettings } from '../../layouts/FinanceLayout'
import type { Counter } from './useCounter'
import { useCounterWords } from './words'

export function PaidOn({ c }: { c: Counter }) {
  const { k, day } = useCounterWords()
  const settings = useFinanceSettings()
  // The shared field takes the school's setting itself: it draws its own picker for Bikram Sambat.
  const calendar = settings.calendarSystem
  const [open, setOpen] = useState(false)
  const held = c.state === 'unsure' || c.state === 'checking'
  const earlier = c.paidDate < c.today && !c.dateProblem
  const note = c.notes.trim()
  const noted = note !== ''
  // The fields open below the fold on a long form: bring them up.
  const fields = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // Braces: a browser may hand back a promise, which an effect must not return.
    fields.current?.scrollIntoView?.({ block: 'nearest' })
  }, [open, c.dateProblem, c.paidDate, noted])
  const label = [earlier ? k('paidOnDay', { date: day(c.paidDate) }) : k('paidToday'), note ? k('noteAdded') : null].filter(Boolean).join(', ')
  const problem =
    c.dateProblem === 'future'
      ? k('dayNotCome', { date: day(c.today) })
      : c.dateProblem === 'early'
        ? k('dayBeforeAccount', {
            name: (c.lines.find((l) => l.studentId === c.accountStart?.studentId)?.studentName ?? '').split(' ')[0],
            date: day(c.accountStart?.start ?? c.today),
          })
        : null

  return (
    <div className="ct-when-block">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-controls="counter-when"
        disabled={held}
        className={earlier || note ? 'ef-press ct-when ct-on' : 'ef-press ct-when'}
      >
        <Calendar aria-hidden="true" />
        <span>{label}</span>
        <ChevronDown aria-hidden="true" />
      </button>
      {open && !held ? (
        <div id="counter-when" ref={fields} className="ct-wf">
          <div className="ct-fld">
            {calendar !== 'bikram_sambat' ? (
              <>
                <label className="ct-fld-label" htmlFor="counter-paid-on">
                  {k('paidOn')}
                </label>
                <div className="ct-inp">
                  <DateInput id="counter-paid-on" className="w-full" value={c.paidDate} onChange={c.setPaidDate} max={c.today} today={c.today} calendarSystem={calendar} />
                </div>
              </>
            ) : (
              <DateInput id="counter-paid-on" label={k('paidOn')} value={c.paidDate} onChange={c.setPaidDate} max={c.today} today={c.today} calendarSystem={calendar} />
            )}
            {problem ? (
              <p role="alert" className="ct-hint ct-bad">
                {problem}
              </p>
            ) : (
              <p className="ct-hint">{c.method === 'cash' && earlier ? k('receiptDayCash', { date: day(c.paidDate) }) : k('receiptDay')}</p>
            )}
          </div>
          <div className="ct-fld">
            <span id="counter-note-label" className="ct-fld-label">
              {k('note')}
            </span>
            <label className="ct-inp">
              <input
                // allow-native-form-control: the counter's drawn field
                id="counter-note"
                value={c.notes}
                maxLength={500}
                aria-labelledby="counter-note-label"
                onChange={(e) => c.setNotes(e.target.value)}
              />
            </label>
            <p className="ct-hint">{k('noteHint')}</p>
          </div>
        </div>
      ) : null}
    </div>
  )
}
