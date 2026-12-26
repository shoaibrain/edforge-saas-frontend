/**
 * The agreement's band: its term on the school year with today, the agreed
 * money and how much came in, and what it costs the school against the
 * standard fees it replaces.
 */
import { useTranslation } from '@edforge/i18n'
import { PulseBand, PulseSection, StackBar } from '@edforge/ui'
import type { AgreementDetail } from '@edforge/types'
import { dayLabel, type CalendarKind, type TermOnYear } from '../../../lib/finance'
import { TermBar } from '../agreements-shared/TermBar'
import { termTone } from '../agreements-shared/term-tone'
import type { AgreementTotals } from '../agreement-detail/agreement-figures'
import type { PageStandard } from './page-model'

export interface AgreementBandProps {
  detail: AgreementDetail
  term: TermOnYear
  standing: string
  ending: boolean
  totals: AgreementTotals | null
  standard: PageStandard
  /** The school's fees did not load, so there is nothing to compare against. */
  standardUnknown?: boolean
  calendar: CalendarKind
  lang: 'en' | 'ne'
  today: string
  money: (n: number) => string
}

export function AgreementBand({ detail, term, standing, ending, totals, standard, standardUnknown, calendar, lang, today, money }: AgreementBandProps) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`agreementPage.${key}`, o)
  const day = (iso: string) => dayLabel(iso, calendar, lang)
  const draft = detail.status === 'draft'
  const termCap = today < detail.effectiveFrom ? k('band.termUpcoming', { date: day(detail.effectiveFrom) }) : today > detail.effectiveTo || standing === 'ended' ? k('band.termEnded', { date: day(detail.effectiveTo) }) : k('band.termDays', { day: term.dayOfTerm, days: term.termDays, left: term.daysLeft })
  const collected = totals?.collected ?? 0
  const owed = totals?.outstanding ?? 0
  const notBilled = totals?.notYetBilled ?? 0
  const pct = totals && totals.billed > 0 ? Math.round((collected / totals.billed) * 100) : 0
  const off = standard.off
  return (
    <PulseBand label={k('band.label')}>
      <PulseSection tone="gold" label={k('band.term')} caption={`${day(detail.effectiveFrom)} – ${day(detail.effectiveTo)} · ${termCap}`}>
        <TermBar term={term} tone={termTone(standing, ending)} size="lg" label={`${day(detail.effectiveFrom)} – ${day(detail.effectiveTo)}`} className="mt-3" />
      </PulseSection>
      <PulseSection
        tone="teal"
        label={k('band.money')}
        value={money(standard.agreed)}
        unit={draft || !totals ? k('band.moneyDraft') : k('band.moneyUnit', { count: totals.invoiceCount, billed: money(totals.billed) })}
        caption={draft || !totals ? undefined : k('band.moneyCaption', { collected: money(collected), percent: pct, owed: money(owed), notBilled: money(notBilled) })}
      >
        {!draft && totals && (
          <StackBar label={k('band.moneyBar', { collected: money(collected), owed: money(owed), notBilled: money(notBilled) })} parts={[{ value: collected, tone: 'done' }, { value: owed, tone: 'red' }, { value: notBilled, tone: 'rest' }]} />
        )}
      </PulseSection>
      <PulseSection
        tone="violet"
        label={k('band.standard')}
        value={off.percent === null ? undefined : money(Math.abs(off.off))}
        unit={standardUnknown ? undefined : off.percent === null ? k('band.standardNone') : off.off >= 0 ? k('band.standardUnit', { percent: off.percent }) : k('band.standardAbove')}
        caption={off.percent === null ? undefined : k('band.standardCaption', { standard: money(standard.standard) })}
      >
        {off.percent !== null && (
          <StackBar
            label={k('band.standardBar', { agreed: money(standard.agreed), standard: money(standard.standard), percent: Math.round((standard.agreed / standard.standard) * 100) })}
            parts={[{ value: Math.min(standard.agreed, standard.standard), tone: 'part' }, { value: Math.max(0, off.off), tone: 'rest' }]}
          />
        )}
      </PulseSection>
    </PulseBand>
  )
}
