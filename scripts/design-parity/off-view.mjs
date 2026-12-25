/**
 * Why a switched-off view (no open, no steps) is wrongly drawn, or null. Views share an address (Today's
 * approvals, counts and new-school views are all /home), so the v2 page being there is not enough to fail:
 * it must say which view it drew, with data-unit on its root, and that unit must be one that is on for the role.
 * `marks` is every data-unit on the page, `shown` the visible ones, `v2` the place of the v2 page or null.
 */
export function viewProblem({ unit, marks, shown, v2, on }) {
  if (marks.includes(unit)) return `the v2 page draws ${unit} (data-unit)`
  if (!v2 || shown.some((u) => on.includes(u))) return null
  return `the v2 page (${v2}) draws this view, not the old page, and no data-unit on it names a unit that is on for them (${on.join(', ') || 'none'}): put data-unit on the page's root`
}
