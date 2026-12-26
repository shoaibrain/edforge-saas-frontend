/** The lines of one bill in a sentence, the words they share said once: "January tuition and residence fee". */
export function billedFor(lines: readonly string[], lang: string): string {
  const list = (words: readonly string[]) => new Intl.ListFormat(lang).format(words)
  if (lines.length < 2) return lines.join('')
  for (const gap of [', ', ' ']) {
    const head = lines[0].slice(0, lines[0].indexOf(gap))
    if (head && lines.every((l) => l.startsWith(head + gap))) return head + gap + list(lines.map((l) => l.slice(head.length + gap.length)))
  }
  return list(lines)
}
