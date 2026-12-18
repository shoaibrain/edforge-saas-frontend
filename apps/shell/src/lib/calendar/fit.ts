/**
 * Every word on a calendar item shows whole (CL-7, R-50). A title takes the
 * lines it needs and swaps to a shorter form when the full one cannot fit; a
 * subline shows whole or not at all, dropping the place before the time. The
 * views draw the first variant that fits and clamp only when the last cannot.
 */

const GRADE_WORD = /(?<!\p{L})(Grades?|कक्षा) (?=[0-9०-९])/gu

/** The title, then the shorter forms the title itself allows, longest first, no repeats. */
export function titleForms(title: string): string[] {
  const forms = [title]
  const bare = title.replace(GRADE_WORD, '').replace(/\s{2,}/g, ' ').trim()
  if (bare && !forms.includes(bare)) forms.push(bare)
  const lead = (bare || title).split(/[,،]\s*/)[0]?.trim()
  if (lead && !forms.includes(lead)) forms.push(lead)
  return forms
}

export interface FitVariant {
  title: string
  /** Sublines that stay, each whole. */
  lines: string[]
}

/**
 * Variants from fullest to barest: every title form with every subline, then
 * the shortest title with sublines whose last parts (the place) go first, then
 * with none. `lines` are lists of parts joined by " · ", time first.
 */
export function fitVariants(title: string, lines: readonly (readonly string[])[]): FitVariant[] {
  const forms = titleForms(title)
  const whole = lines.map((parts) => parts.join(' · ')).filter(Boolean)
  const variants: FitVariant[] = forms.map((form) => ({ title: form, lines: whole }))
  const shortest = forms[forms.length - 1] ?? title
  const longest = Math.max(0, ...lines.map((parts) => parts.length))
  for (let keep = longest - 1; keep >= 1; keep--) {
    const trimmed = lines.map((parts) => parts.slice(0, Math.min(parts.length, keep)).join(' · ')).filter(Boolean)
    if (trimmed.length > 0 && trimmed.join('|') !== variants[variants.length - 1]!.lines.join('|')) variants.push({ title: shortest, lines: trimmed })
  }
  if (whole.length > 0) variants.push({ title: shortest, lines: [] })
  return variants
}

/** The first variant `fits` accepts; the barest when none does. */
export function pickVariant(variants: readonly FitVariant[], fits: (variant: FitVariant) => boolean): number {
  const at = variants.findIndex(fits)
  return at >= 0 ? at : variants.length - 1
}
