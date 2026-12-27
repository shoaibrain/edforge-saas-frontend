import type { LiveFace, LiveStop } from '@edforge/ui'

export const DRIVE_STATES = ['default', 'stopped', 'stand-in', 'before', 'offline', 'done', 'empty', 'loading', 'error'] as const
export const BUS_STATES = ['default', 'on-board', 'late', 'afternoon', 'error', 'no-bus', 'two-children', 'offline', 'loading'] as const
export type DriveState = (typeof DRIVE_STATES)[number]
export type BusState = (typeof BUS_STATES)[number]

export const ROBERT: LiveFace = { id: 's16', name: 'Robert Turner' }
export const WALTER: LiveFace = { id: 's22', name: 'Walter Dawson' }
export const ETHAN: LiveFace = { id: 'k-ethan', name: 'Ethan Carter' }
export const ANNA: LiveFace = { id: 'k-anna', name: 'Anna Carter' }
export const MAYA: LiveFace = { id: 'maya', name: 'Maya Carter' }

/** Bus 2 this morning, 12 minutes late (driver's side column). */
export function morning(stopped: boolean): LiveStop[] {
  const stops: LiveStop[] = [
    { key: 'mc', name: 'Mill Creek bus stop', time: '7:52', state: 'done' },
    { key: 'ma', name: 'Maple Avenue', time: '8:03', state: 'done' },
    { key: 'bus', name: stopped ? 'Mill Creek plaza · here now' : 'On the way to Mill Creek plaza', time: stopped ? '8:24' : undefined, state: 'bus' },
    { key: 'mp', name: 'Mill Creek plaza', time: '8:24', state: 'mine' },
    { key: 'ce', name: 'Cedar', time: '8:33', state: 'next' },
    { key: 'dd', name: 'Dogwood Drive', time: '8:44', state: 'next' },
    { key: 'sc', name: 'School', time: '8:56', state: 'next' },
  ]
  return stopped ? stops.filter((s) => s.key !== 'mp') : stops
}

export const BEFORE: LiveStop[] = [
  { key: 'mc', name: 'Mill Creek bus stop', time: '7:45', state: 'mine' },
  { key: 'ma', name: 'Maple Avenue', time: '7:58', state: 'next' },
  { key: 'mp', name: 'Mill Creek plaza', time: '8:12', state: 'next' },
  { key: 'ce', name: 'Cedar', time: '8:21', state: 'next' },
  { key: 'dd', name: 'Dogwood Drive', time: '8:30', state: 'next' },
  { key: 'sc', name: 'School', time: '8:44', state: 'next' },
]

/** Ethan's stop line as his parent sees it. */
export function ethan(state: BusState): LiveStop[] {
  if (state === 'on-board') {
    return [
      { key: 'mc', name: 'Mill Creek bus stop', time: '7:52', state: 'done' },
      { key: 'ma', name: 'Maple Avenue', time: '8:03', state: 'done' },
      { key: 'mp', name: 'Mill Creek plaza · Ethan got on', time: '8:12', state: 'done' },
      { key: 'ce', name: 'Cedar', state: 'bus' },
      { key: 'sc', name: 'School', time: '8:44', state: 'mine' },
    ]
  }
  const late = state === 'late'
  return [
    { key: 'mc', name: 'Mill Creek bus stop', time: '7:45', state: 'done' },
    { key: 'ma', name: 'Maple Avenue', time: late ? '8:15' : '8:03', state: 'done' },
    { key: 'bus', name: state === 'error' ? 'Last seen here' : 'On the way', state: 'bus' },
    { key: 'mp', name: 'Mill Creek plaza · your stop', time: late ? '8:24' : '8:12', state: 'mine' },
    { key: 'sc', name: 'School', time: late ? '8:56' : '8:44', state: 'next' },
  ]
}

/** The golden page's stand-in stop photo: a plain drawing of a church and a tower (a real stop has a photo). */
const STOP_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 150"><rect width="320" height="150" fill="#3a3732"/><path d="M0 118 L70 80 L130 104 L190 62 L250 98 L320 72 V150 H0 Z" fill="#4a463f"/><path d="M228 22 L214 120 M228 22 L242 120 M219 86 L237 86 M223 56 L233 56" stroke="#a8a196" stroke-width="3" fill="none"/><path d="M116 124 L146 96 L176 124 Z" fill="#8c867c"/><rect x="124" y="124" width="44" height="20" fill="#8c867c"/><rect x="140" y="130" width="12" height="14" fill="#3a3732"/><rect y="142" width="320" height="8" fill="#5e5a52"/></svg>`
export const STOP_PHOTO = { src: `data:image/svg+xml,${encodeURIComponent(STOP_SVG)}`, alt: 'Photo of the stop: a small church beside a cell tower' }
