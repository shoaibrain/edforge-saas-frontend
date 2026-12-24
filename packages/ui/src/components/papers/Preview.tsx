import type { CSSProperties } from 'react'
import { Lock } from 'lucide-react'
import { boxOf, edgesFor, kindOf, outlineOf, SHAPE_VIEWBOX, type PreviewSize } from './kinds'
import type { Face } from './types'

export interface PreviewProps {
  /** A kind id from the registry ('transcript', 'idcard', …). */
  kind: string
  face: Face
  size: PreviewSize
  /** How many documents this stands for: edges show behind it (a stack). */
  count?: number
  /** The set is still coming in, so its edges don't line up yet. */
  loose?: boolean
  /** Show the photo as it was taken instead of straightened. */
  asTaken?: boolean
  /** It just came in: it lands once. */
  arrive?: boolean
  /** While it is being read, the veil moves down the page once, over t seconds. */
  run?: boolean
  t?: number
}

function faceClass(face: Face): string {
  switch (face.is) {
    case 'waiting':
      return ' wait'
    case 'reading':
      return ' read'
    case 'unreadable':
      return ' dark'
    default:
      return ''
  }
}

function imageOf(face: Face, asTaken: boolean): string | undefined {
  if (face.is === 'unreadable') return face.taken.small
  if (face.is === 'ready') return (asTaken && face.taken ? face.taken : face.pages[0])?.small
  if (face.is === 'waiting' || face.is === 'reading') return face.pages?.[0]?.small
  return undefined
}

/** Draws the document at any size, in one state. Never text, never a click. */
export function Preview({ kind, face, size, count = 1, loose, asTaken = false, arrive, run, t }: PreviewProps) {
  const k = kindOf(kind)
  const b = boxOf(kind, size)
  const card = k.shape === 'card' ? ' card' : ''
  const style = { width: b.w, height: b.h, ...(t ? { '--ed-t': `${t}s` } : null) } as CSSProperties
  let leaf
  if (face.is === 'blank') {
    leaf = (
      <span className={`ed-leaf blank${card}`} style={style} aria-hidden="true">
        <svg viewBox={SHAPE_VIEWBOX[k.shape]} preserveAspectRatio="none" dangerouslySetInnerHTML={{ __html: outlineOf(kind) }} />
      </span>
    )
  } else if (face.is === 'private') {
    leaf = (
      <span className={`ed-leaf blank shut${card}`} style={style} aria-hidden="true">
        <Lock className="ef-ico" strokeWidth={1.75} aria-hidden="true" />
      </span>
    )
  } else {
    const src = imageOf(face, asTaken)
    leaf = (
      <span className={`ed-leaf real${faceClass(face)}${card}${run ? ' run' : ''}${arrive ? ' arrive' : ''}`} data-clarity-mask="true" style={style} aria-hidden="true">
        {src ? <img className="ed-pg ed-img" src={src} alt="" loading="lazy" decoding="async" draggable={false} /> : null}
        {face.is === 'waiting' ? <span className="ed-veil" /> : null}
        {face.is === 'reading' ? <span className="ed-veil" style={{ top: `${Math.max(0, Math.min(100, face.progress))}%` }} /> : null}
      </span>
    )
  }
  const n = edgesFor(count)
  if (!n) return leaf
  /* An unfinished set leans the same amount to the eye at any size: more on a small stack, less on a large one. */
  const lean = Math.max(1.8, Math.min(4.4, 380 / b.w)).toFixed(1)
  const backs = []
  for (let i = n; i > 0; i--) backs.push(<span key={i} className={`ed-back${face.is === 'blank' ? ' blank' : ''}${card}`} style={{ '--i': i } as CSSProperties} />)
  return (
    <span className={`ed-pile${loose ? ' loose' : ''}`} style={{ '--lean': `${lean}deg` } as CSSProperties}>
      {backs}
      {leaf}
    </span>
  )
}
