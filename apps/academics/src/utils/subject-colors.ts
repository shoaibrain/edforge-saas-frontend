/**
 * Subject chip colours: a crayon soft fill with its ink, so the chip reads in
 * both themes.
 */

type Crayon = 'teal' | 'orange' | 'violet' | 'gold' | 'blue'

function crayon(hue: Crayon): { bg: string; text: string } {
  return { bg: `rgb(var(--crayon-${hue}-soft))`, text: `rgb(var(--crayon-${hue}-ink))` }
}

export function getSubjectChipStyle(subject: string): { bg: string; text: string } {
  const s = subject?.toLowerCase() ?? ''

  if (s.includes('math')) return crayon('violet')
  if (s.includes('science')) return crayon('teal')
  if (s.includes('english') || s.includes('ela') || s.includes('language')) return crayon('orange')
  if (s.includes('social') || s.includes('history')) return crayon('blue')
  if (s.includes('art') || s.includes('music') || s.includes('drama')) return crayon('gold')
  if (s.includes('voc') || s.includes('tech') || s.includes('auto')) return crayon('gold')
  if (s.includes('pe') || s.includes('physical')) return crayon('teal')

  return { bg: 'rgb(var(--background-tertiary))', text: 'rgb(var(--text-secondary))' }
}
