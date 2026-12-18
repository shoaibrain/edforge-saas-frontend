/** A fee's grades as the school reads them: "All grades", "Grade 1 – 5", or a list. */
export function gradeSpan(fee: { gradeLevels: string[] }, grades: readonly string[], label: (g: string) => string, allLabel: string): string {
  const own = fee.gradeLevels ?? []
  if (own.length === 0 || grades.every((g) => own.includes(g))) return allLabel
  const idx = own.map((g) => grades.indexOf(g)).filter((i) => i >= 0).sort((a, b) => a - b)
  const run = idx.length > 1 && idx.every((v, i) => i === 0 || v === idx[i - 1] + 1)
  if (run) return `${label(grades[idx[0]])} – ${label(grades[idx[idx.length - 1]])}`
  return own.map(label).join(', ')
}
