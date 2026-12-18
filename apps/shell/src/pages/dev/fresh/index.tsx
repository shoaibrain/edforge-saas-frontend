/**
 * Dev fixture (FS-12): FreshLine and the waiting-save line in the states of the
 * approved Today, Students and classroom stream screens. `?state=offline` draws
 * the offline state. Development builds only.
 */
import { FreshLine, WaitingNote } from '@edforge/ui'

const TZ = 'Asia/Kathmandu'
// 10:48 AM and 10:42 AM on 1 Poush 2083 in Kathmandu.
const AS_OF = Date.parse('2026-12-16T05:03:00Z')
const LAST_PAYMENT = Date.parse('2026-12-16T04:57:00Z')
const SENT = Date.parse('2026-12-16T05:07:00Z')

const card = 'rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] p-4 shadow-sm'
const heading = 'font-display text-xl leading-6.5 font-semibold text-[rgb(var(--text-primary))]'

const STUDENTS = [
  ['Aarav Shrestha', 'Grade 7 B', 'Present'],
  ['Nisha Rai', 'Grade 7 B', 'Absent'],
  ['Bibek Tamang', 'Grade 7 B', 'Late'],
]

export default function FreshDevPage() {
  const offline = new URLSearchParams(window.location.search).get('state') === 'offline'
  const waiting = offline ? 3 : 0
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-6 px-4 pb-32 pt-6" data-surface="ground">
      <section className={card} data-surface="paper" aria-labelledby="fresh-counter">
        <h2 id="fresh-counter" className={heading}>
          The counter this morning
        </h2>
        <p className="mt-1 text-phone-subhead leading-5.5 text-[rgb(var(--text-primary))]">
          14 payments, NPR 38,400
        </p>
        <FreshLine className="mt-1" asOf={AS_OF} newest={LAST_PAYMENT} timeZone={TZ} offline={offline} waiting={waiting} />
      </section>

      <section className={card} data-surface="paper" aria-labelledby="fresh-students">
        <h2 id="fresh-students" className={heading}>
          Students
        </h2>
        <FreshLine className="mt-1" asOf={AS_OF} timeZone={TZ} offline={offline} waiting={waiting} />
        <ul className="mt-3 divide-y divide-[rgb(var(--separator))]">
          {STUDENTS.map(([name, group, mark]) => (
            <li key={name} className="flex items-center justify-between py-3 text-phone-subhead leading-5">
              <span className="flex flex-col">
                <span className="font-medium text-[rgb(var(--text-primary))]">{name}</span>
                <span className="text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{group}</span>
              </span>
              <span className="text-phone-footnote text-[rgb(var(--text-secondary))]">{mark}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-3" aria-label="Saves waiting in place">
        <article className={`${card} border border-dashed border-[rgb(var(--separator))] shadow-none`} data-surface="paper">
          <p className="text-phone-subhead font-semibold leading-5 text-[rgb(var(--text-primary))]">Sita Gurung</p>
          <p className="text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">Science · notice</p>
          <p className="mt-2 text-phone-subhead leading-5.5 text-[rgb(var(--text-primary))]">
            Bring your science copies tomorrow; the diagrams get checked in class.
          </p>
          <WaitingNote
            className="mt-3.5 border-t-[0.5px] border-[rgb(var(--separator))] pt-3"
            save={{ status: offline ? 'waiting' : 'sending' }}
            offline={offline}
          />
        </article>
        <article className={card} data-surface="paper">
          <p className="text-phone-subhead font-semibold leading-5 text-[rgb(var(--text-primary))]">Grade 7 B attendance</p>
          <WaitingNote className="mt-3" save={{ status: 'sent', sentAt: SENT }} timeZone={TZ} />
        </article>
        <article className={card} data-surface="paper">
          <p className="text-phone-subhead font-semibold leading-5 text-[rgb(var(--text-primary))]">Grade 5 A attendance</p>
          <WaitingNote
            className="mt-3"
            save={{ status: 'parked', reason: { status: 422, code: 'SECTION_CLOSED' } }}
            onRetry={() => undefined}
            onDiscard={() => undefined}
          />
        </article>
      </section>
    </main>
  )
}
