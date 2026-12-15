/**
 * The Academics overview's sections under the band (Round 4, Anchor 2):
 *
 * - By grade: one row per grade in the school's grade order, the year's
 *   enrolment and today's attendance (marked, present, absent), with a share
 *   bar of the grade marked. It replaces the per-classroom picture strip,
 *   which guessed a classroom's grade from its name and drew 116 tiles at a
 *   large school. Rows, not a table, so a phone reads it too;
 * - Exams: the year's exams by stage, draft → under way → results built →
 *   published, and the ones ready to publish as the panel's link;
 * - the term's progress, as the band's strip.
 *
 * Every figure is from the overview's own reads; one the server does not
 * send is left out, never drawn as 0.
 */
import { localDigits, useSchoolDate } from '@edforge/date-utils'
import { ProgressBarChart } from '@edforge/ui'
import { useAcademicsI18n } from '../../lib/i18n'
import type { TermProgress } from '../../lib/overview/academics-rollup'

function useText() {
  const { t, formatNumber, i18n } = useAcademicsI18n()
  const n = (v: number) => localDigits(formatNumber(v), i18n.language)
  return { t, n, k: (key: string, o?: Record<string, unknown>) => t(`moduleOverview.band.${key}`, o) }
}

/** The band's strip: how far through the term today is. */
export function TermStrip({ term }: { term: TermProgress }) {
  const { k, n } = useText()
  const { format } = useSchoolDate()
  return (
    <ProgressBarChart
      value={term.day}
      max={term.days}
      tone="blue"
      lead={<span className="text-phone-subhead">{k('term.day', { day: n(term.day), days: n(term.days) })}</span>}
      start={term.name}
      end={k('term.ends', { date: format(term.end, 'monthDay') })}
    />
  )
}
