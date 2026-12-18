/**
 * The review's photo stand-in (`EdForge.face` in design-review/ds/bundle.js),
 * for the development fixture only: a flat grey head and shoulders, different
 * for each person, so the fixture can be compared with the approved screens.
 * The app shows real photos.
 */
const SKIN = ['#a9b0b3', '#9da5a8', '#b3b9bb', '#959da0', '#a3abae']
const HAIR = ['#5d6568', '#535b5e', '#676f72', '#4b5255']
const WALL = ['#e3e6e7', '#dfe3e4', '#e6e8e8']
const ID = ['#dfe5ea', '#e2e7eb']
const UNIFORM = ['#7f888c', '#868f93', '#798286']
const CLOTHES = ['#8a9396', '#7d8689', '#939b9e', '#858d90']

function hashOf(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

export function standInPhoto(name: string, kind: 'student' | 'staff', hair?: 'long' | 'short'): string {
  const h = hashOf(name + kind)
  const p = <T,>(a: T[], k: number) => a[(h >>> k) % a.length]
  const skin = p(SKIN, 0)
  const hc = p(HAIR, 3)
  const wall = kind === 'student' ? p(ID, 6) : p(WALL, 6)
  const cloth = kind === 'student' ? p(UNIFORM, 9) : p(CLOTHES, 9)
  const long = hair ? hair === 'long' : (h >>> 12) % 3 === 0
  const tilt = ((h >>> 15) % 7) - 3
  const hx = 50 + ((h >>> 18) % 7) - 3
  const back = long ? `<path d="M${hx - 21} 40 Q${hx - 24} 78 ${hx - 14} 92 L${hx + 14} 92 Q${hx + 24} 78 ${hx + 21} 40 Z" fill="${hc}"/>` : ''
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="${wall}"/>` +
    `<g transform="rotate(${tilt} 50 60) translate(50 46) scale(1.42) translate(-50 -46)">${back}` +
    `<path d="M8 104 Q12 74 ${hx - 6} 70 L${hx + 6} 70 Q88 74 92 104 Z" fill="${cloth}"/>` +
    `<rect x="${hx - 7}" y="56" width="14" height="16" rx="6" fill="${skin}"/>` +
    `<ellipse cx="${hx}" cy="44" rx="16" ry="19.5" fill="${skin}"/>` +
    `<path d="M${hx - 17} 44 Q${hx - 18} 22 ${hx} 22 Q${hx + 18} 22 ${hx + 17} 44 Q${hx + 12} 31 ${hx} 31 Q${hx - 12} 31 ${hx - 17} 44 Z" fill="${hc}"/>` +
    `</g></svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}
