/**
 * The Agreements band: what is in force today and for how many children,
 * what the agreements in force are worth and how much of it has come in,
 * and the to-do flags. The page's one action, New agreement, sits in the
 * page head above it (P-3 `agreements`).
 */
import { useTranslation } from '@edforge/i18n'
import { Flag, PulseBand, PulseSection, StackBar } from '@edforge/ui'
import type { AgreementsSearch } from '../../../lib/finance'
import type { AgreementFlag, AgreementsView } from './agreement-view'

export interface AgreementsBandProps {
  view: AgreementsView
  search: AgreementsSearch
  todayLabel: string
  money: (n: number) => string
  onFlag: (flag: AgreementFlag) => void
  loading?: boolean
}

const FLAGS: { id: AgreementFlag; tone: 'blue' | 'red' | 'gold' | 'orange' | 'violet' }[] = [
  { id: 'draft', tone: 'blue' },
  { id: 'behind', tone: 'red' },
  { id: 'not_billed', tone: 'gold' },
  { id: 'ending', tone: 'orange' },
  { id: 'test', tone: 'violet' },
]

export function AgreementsBand({ view, search, todayLabel, money, onFlag, loading }: AgreementsBandProps) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`agreementsList.${key}`, o)
  const b = view.band
  const flags = FLAGS.filter((f) => view.flags[f.id] > 0)
  return (
    <PulseBand
      // On a phone the columns are two to a row while each has room for its words; with large text they stack.
      className="max-sm:[&>div:last-child]:grid-cols-[repeat(auto-fit,minmax(min(100%,10.5rem),1fr))]"
      label={k('band')}
      head={
        <span>
          <b className="font-semibold text-[rgb(var(--text-primary))]">{k('head')}</b> · {todayLabel}
        </span>
      }
    >
      <PulseSection
        tone="gold"
        label={k('inForce.label')}
        value={loading ? '—' : String(b.agreements)}
        unit={k('inForce.unit', { count: b.agreements, children: b.children })}
        caption={loading ? undefined : `${k('inForce.families', { count: b.families })} · ${k('inForce.singles', { count: b.singles })}`}
      >
        <StackBar label={k('inForce.bar', { families: b.families, singles: b.singles })} parts={[{ value: b.families, tone: 'part' }, { value: b.singles, tone: 'rest' }]} />
      </PulseSection>
      <PulseSection
        tone="teal"
        label={k('money.label')}
        value={loading ? '—' : money(b.agreed)}
        unit={k('money.unit', { billed: money(b.billed) })}
        caption={loading ? undefined : k('money.caption', { collected: money(b.collected), owed: money(b.outstanding), notBilled: money(b.notBilled) })}
      >
        <StackBar
          label={k('money.bar', { collected: money(b.collected), owed: money(b.outstanding), notBilled: money(b.notBilled) })}
          parts={[{ value: b.collected, tone: 'done' }, { value: b.outstanding, tone: 'red' }, { value: b.notBilled, tone: 'rest' }]}
        />
      </PulseSection>
      <PulseSection tone="orange" label={k('todo.label')} caption={flags.length ? k('todo.caption') : k('todo.none')}>
        <span className="flex flex-wrap gap-2" role="group" aria-label={k('todo.label')}>
          {flags.map((f) => (
            <Flag key={f.id} tone={f.tone} count={view.flags[f.id]} label={k(`todo.${f.id}`)} pressed={search.flag === f.id} onClick={() => onFlag(f.id)} />
          ))}
        </span>
      </PulseSection>
    </PulseBand>
  )
}
