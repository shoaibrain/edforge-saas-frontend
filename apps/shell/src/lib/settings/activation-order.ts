/**
 * The activation checks in the order a person meets them on the School year
 * page: open the year, mark it current, terms, calendar, school day. The
 * server's order is not that, so "Mark as current" could read done above an
 * undone "Open a school year". Unknown keys keep their order, after these.
 */
const SETUP_ORDER = ['academic_year_active', 'current_academic_year', 'grading_periods', 'calendar_generated', 'bell_schedule']

export function inSetupOrder<T extends { key: string }>(steps: readonly T[]): T[] {
  const rank = (key: string) => {
    const i = SETUP_ORDER.indexOf(key)
    return i === -1 ? SETUP_ORDER.length : i
  }
  return steps
    .map((step, index) => ({ step, index }))
    .sort((a, b) => rank(a.step.key) - rank(b.step.key) || a.index - b.index)
    .map(({ step }) => step)
}
