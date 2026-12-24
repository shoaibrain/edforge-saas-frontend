/** "Ethan Carter" → "Ethan C.", as a seat or a board writes a name. */
export function shortName(name: string): string {
  const w = name.trim().split(/\s+/)
  return w.length > 1 ? `${w[0]} ${Array.from(w[w.length - 1])[0]}.` : (w[0] ?? '')
}
