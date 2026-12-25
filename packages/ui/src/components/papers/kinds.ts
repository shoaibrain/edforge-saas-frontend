import { OUTLINES } from './outlines'

/** The proportions a document stands at. Every preview, tile and reader size comes from these. */
export type Shape = 'page' | 'wide' | 'card' | 'slip' | 'photo'

export const SHAPE_RATIO: Record<Shape, number> = {
  page: 680 / 880,
  wide: 880 / 680,
  card: 560 / 353,
  slip: 480 / 662,
  photo: 544 / 704,
}

/** The outline's drawing box, per shape (the viewBox of its SVG). */
export const SHAPE_VIEWBOX: Record<Shape, string> = {
  page: '0 0 136 176',
  photo: '0 0 136 176',
  wide: '0 0 202 156',
  card: '0 0 170 107',
  slip: '0 0 116 160',
}

/** What its one line leads with: the amount, the end date, the term, who issued it. */
export type KindLead =
  | 'who issued it'
  | 'the last school'
  | 'who wrote it'
  | 'what it is'
  | 'the year'
  | 'good through'
  | 'the school'
  | 'who it is with'
  | 'the term'
  | 'the amount'
  | 'the balance'
  | 'how many'
  | 'the class'
  | 'the dates'
  | 'the prices'
  | 'when it was taken'
  | 'its type and size'
  | 'who it is to'
  | ''

export interface DocumentKind {
  id: string
  shape: Shape
  /** Someone gave it to the school, or EdForge made it. */
  from: 'brought' | 'issued'
  lead: KindLead
  /** Its own outline, or the id of another kind's to borrow until someone draws one. */
  outline: string
  /** It runs out, so Status can warn before it does. */
  ends?: boolean
  /** It has pages to turn (the reader shows a rail of them). */
  many?: boolean
}

const KINDS: Record<string, DocumentKind> = {}

/** A new kind is one entry. No new component, no new CSS. */
export function registerKind(id: string, shape: Shape, from: DocumentKind['from'], lead: KindLead, more: Partial<Omit<DocumentKind, 'id' | 'shape' | 'from' | 'lead'>> = {}): DocumentKind {
  const kind: DocumentKind = { id, shape, from, lead, outline: id, ...more }
  KINDS[id] = kind
  return kind
}

registerKind('birth', 'page', 'brought', 'who issued it')
registerKind('records', 'page', 'brought', 'the last school')
registerKind('report', 'page', 'brought', 'the last school')
registerKind('letter', 'page', 'brought', 'who wrote it')
registerKind('bill', 'page', 'brought', 'what it is')
registerKind('form', 'page', 'brought', 'the year')
registerKind('idcard', 'card', 'issued', 'good through', { ends: true })
registerKind('registration', 'card', 'brought', 'good through', { ends: true })
registerKind('insurance', 'card', 'brought', 'good through', { ends: true })
registerKind('license', 'card', 'brought', 'good through', { ends: true })
registerKind('socialcard', 'card', 'brought', 'who issued it')
registerKind('teaching', 'page', 'brought', 'good through', { ends: true })
registerKind('diploma', 'wide', 'brought', 'the school')
registerKind('contract', 'page', 'brought', 'who it is with', { ends: true })
registerKind('certificate', 'page', 'brought', 'who issued it', { ends: true })
registerKind('taxletter', 'page', 'brought', 'who issued it')
registerKind('emissions', 'page', 'brought', 'good through', { ends: true })
registerKind('fitness', 'page', 'brought', 'good through', { ends: true })
registerKind('issued', 'page', 'issued', 'the term')
registerKind('invoice', 'page', 'issued', 'the amount')
registerKind('receipt', 'slip', 'issued', 'the amount')
registerKind('statement', 'page', 'issued', 'the balance')
registerKind('handbook', 'page', 'brought', 'the year', { many: true })
registerKind('day', 'page', 'brought', '', { outline: 'letter' })
registerKind('daysoff', 'page', 'brought', '', { outline: 'letter' })
registerKind('students', 'wide', 'brought', 'how many')
registerKind('staff', 'wide', 'brought', 'how many')
registerKind('timetable', 'wide', 'brought', 'the class')
registerKind('year', 'wide', 'brought', 'the dates')
registerKind('tuition', 'page', 'brought', 'the prices')
registerKind('photo', 'photo', 'brought', 'when it was taken')
registerKind('other', 'page', 'brought', 'its type and size')
registerKind('home', 'page', 'issued', 'who it is to', { outline: 'letter' })

/** The kind for an id; an unknown id is shown as "other", never as a broken part. */
export function kindOf(id: string): DocumentKind {
  return KINDS[id] ?? (KINDS.other as DocumentKind)
}

export function listKinds(): DocumentKind[] {
  return Object.values(KINDS)
}

/** Width over height for a kind. */
export function ratioOf(id: string): number {
  return SHAPE_RATIO[kindOf(id).shape]
}

/** The SVG body of a kind's outline (static markup from the design kit, never user data). */
export function outlineOf(id: string): string {
  const k = kindOf(id)
  return (OUTLINES[k.outline] ?? OUTLINES.other ?? (() => ''))()
}

/** A preview's size: give a height or a width, the other follows the kind's shape. */
export type PreviewSize = { h: number; w?: undefined } | { w: number; h?: undefined }

export function boxOf(id: string, size: PreviewSize): { w: number; h: number } {
  const R = ratioOf(id)
  if (size.w) return { w: size.w, h: Math.round(size.w / R) }
  return { w: Math.round((size.h ?? 0) * R), h: size.h ?? 0 }
}

/** One paper is never a stack. Two show one edge, more show two; the words say how many. */
export function edgesFor(count: number): number {
  return Math.min(Math.max(count, 1) - 1, 2)
}
