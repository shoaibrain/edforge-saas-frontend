/**
 * Icons the approved design draws in an earlier lucide shape than the installed
 * package. Import these three from here, never from lucide-react, so a thing
 * keeps one glyph on every screen (CL-8). Every other icon matches the package.
 */
import { createLucideIcon } from 'lucide-react'

const p = (key: string, d: string): ['path', { d: string; key: string }] => ['path', { d, key }]

export const ListChecksIcon = createLucideIcon('list-checks', [
  p('a', 'm3 17 2 2 4-4'),
  p('b', 'm3 7 2 2 4-4'),
  p('c', 'M13 6h8'),
  p('d', 'M13 12h8'),
  p('e', 'M13 18h8'),
])

export const MegaphoneIcon = createLucideIcon('megaphone', [
  p('a', 'm3 11 18-5v12L3 14v-3z'),
  p('b', 'M11.6 16.8a3 3 0 1 1-5.8-1.6'),
])

export const HeartPulseIcon = createLucideIcon('heart-pulse', [
  p('a', 'M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z'),
  p('b', 'M3.22 12H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27'),
])
