/** Characters the shell header's caption holds on one line at 360–430 px. */
const CAPTION_CHARS = 38

/** "School · date" on one line: the school name gives way first (live audit L-16). */
export function oneLineCaption(school: string | undefined, date: string, max = CAPTION_CHARS): string {
  if (!school) return date
  const room = max - date.length - 3
  const name = school.length <= room ? school : room > 4 ? `${school.slice(0, room - 1).trimEnd()}…` : ''
  return name ? `${name} · ${date}` : date
}
