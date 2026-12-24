/**
 * The bundle budget's rules, apart from reading files (scripts/check-bundle-budget.mjs).
 *
 * A named chunk (`named` in scripts/bundle-budget.json) is one chunk the build
 * names on purpose (`webpackChunkName`), so its file is `<name>.<hash>.js`. It
 * has its own cap, it must exist, and it leaves the over-150 count and the
 * largest-chunk figure to every other chunk. Totals still count it.
 */
export const LIMIT_KB = 150

const baseName = (file) => file.split('/').pop() ?? file

/** The named entry a chunk file belongs to, if any. */
export function namedOf(file, named = {}) {
  const base = baseName(file)
  return Object.keys(named).find((name) => base.startsWith(`${name}.`)) ?? null
}

/** chunks: [{ file, gzipKB }] sorted largest first; returns the figures the budget holds. */
export function measure(chunks, named = {}) {
  const kb = (n) => Math.round(n * 10) / 10
  const rest = chunks.filter((c) => !namedOf(c.file, named))
  return {
    totalGzipKB: kb(chunks.reduce((n, c) => n + c.gzipKB, 0)),
    largestGzipKB: rest[0]?.gzipKB ?? 0,
    over150: rest.filter((c) => c.gzipKB > LIMIT_KB).length,
    chunks: chunks.length,
    named: Object.fromEntries(
      Object.keys(named).map((name) => {
        const found = chunks.filter((c) => namedOf(c.file, named) === name)
        return [name, { count: found.length, gzipKB: found.reduce((n, c) => Math.max(n, c.gzipKB), 0) }]
      }),
    ),
  }
}

/** The reasons a build is over its budget (empty when within). */
export function overBudget(measured, budget) {
  const named = budget.named ?? {}
  return [
    measured.totalGzipKB > budget.totalGzipKB * 1.01 && `total ${measured.totalGzipKB} KB > ${budget.totalGzipKB} KB`,
    measured.largestGzipKB > budget.largestGzipKB * 1.01 && `largest chunk ${measured.largestGzipKB} KB > ${budget.largestGzipKB} KB`,
    measured.over150 > budget.over150 && `${measured.over150} chunks over ${LIMIT_KB} KB > ${budget.over150}`,
    ...Object.entries(named).flatMap(([name, rule]) => {
      const m = measured.named?.[name] ?? { count: 0, gzipKB: 0 }
      if (m.count !== 1) return [`named chunk "${name}": ${m.count} files named ${name}.*.js, expected 1 (lost its webpackChunkName?)`]
      return m.gzipKB > rule.maxGzipKB ? [`named chunk "${name}" ${m.gzipKB} KB > ${rule.maxGzipKB} KB`] : []
    }),
  ].filter(Boolean)
}
