/**
 * Ratchet logic: per-rule counts that may only go down.
 *
 * A rule missing from the baseline has a baseline of 0, so a brand-new rule is
 * a hard rule until someone commits a count for it.
 */

export function compare(baseline, current) {
  const rows = []
  const ids = [...new Set([...Object.keys(baseline), ...Object.keys(current)])].sort()
  for (const id of ids) {
    const base = baseline[id] ?? 0
    const now = current[id] ?? 0
    const status = now > base ? 'up' : now < base ? 'down' : 'same'
    rows.push({ id, base, now, status })
  }
  return {
    rows,
    regressions: rows.filter((r) => r.status === 'up'),
    improvements: rows.filter((r) => r.status === 'down'),
    ok: rows.every((r) => r.status !== 'up'),
  }
}

/**
 * The baseline after `--update`: each count lowered to today's, never raised.
 * A rule new to the baseline is recorded at today's count (that is the commit
 * introducing it, reviewed as such); rules that no longer exist are dropped.
 */
export function lowerBaseline(baseline, current) {
  const next = {}
  for (const id of Object.keys(current).sort()) {
    const base = baseline[id]
    next[id] = base === undefined ? current[id] : Math.min(base, current[id])
  }
  return next
}

export function formatReport({ rows, regressions, improvements }, { findings = {}, limit = 25 } = {}) {
  const lines = ['rule                                   base    now']
  for (const r of rows) {
    const mark = r.status === 'up' ? 'UP  ✖' : r.status === 'down' ? 'down' : '='
    lines.push(`${r.id.padEnd(36)} ${String(r.base).padStart(5)}  ${String(r.now).padStart(5)}  ${mark}`)
  }
  for (const r of regressions) {
    const list = findings[r.id] ?? []
    lines.push('', `✖ ${r.id}: ${r.now} (baseline ${r.base}). Fix the new finding(s) below; the baseline may not rise.`)
    for (const f of list.slice(0, limit)) lines.push(`   ${f}`)
    if (list.length > limit) lines.push(`   … and ${list.length - limit} more (pnpm check:guardrails --verbose)`)
  }
  if (improvements.length) {
    lines.push(
      '',
      `✓ ${improvements.length} count(s) went down: ${improvements.map((r) => `${r.id} ${r.base}→${r.now}`).join(', ')}.`,
      '  Lock the gain in: run `pnpm check:guardrails --update` and commit scripts/guardrails/baseline.json.',
    )
  }
  return lines.join('\n')
}
