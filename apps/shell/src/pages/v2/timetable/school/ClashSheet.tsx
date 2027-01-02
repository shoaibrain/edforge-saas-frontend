/** The day's teacher clashes, by period: who, and the lessons they are down for at once. */
import { Sheet } from '@edforge/ui'
import { clock } from '../../today/model/words'
import type { DayPlan } from './model'

export function ClashSheet({ plan, open, onClose }: { plan: DayPlan; open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="Teacher clashes" padded={false} closeOnBack>
      <ul className="m-0 list-none divide-y-[0.5px] divide-separator p-0">
        {plan.clashes.map((c) => {
          const period = plan.periods[c.period]
          return (
            <li key={`${c.period}:${c.staffId}`} className="px-4 py-2.5">
              <span className="block text-phone-body font-semibold leading-5.5">{c.name ?? 'A teacher'}</span>
              <span className="block text-phone-footnote text-text-secondary">
                {`Period ${period.number}${period.start ? `, ${clock(period.start)}` : ''}`}
              </span>
              {c.places.map((p) => (
                <span key={`${p.subject}:${p.classes.join()}`} className="block text-phone-footnote">{`${p.classes.join(' and ')} · ${p.subject}`}</span>
              ))}
            </li>
          )
        })}
      </ul>
    </Sheet>
  )
}
