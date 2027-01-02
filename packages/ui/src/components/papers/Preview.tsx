import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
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
  /** Counts the papers that came into this set. Each rise slides one in behind the top paper; a set that
   *  stops being loose at the same time squares up only once it has landed. */
  landed?: number
}

const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

/* A paper comes in: it slides down behind the top one (kit land(), 360 ms), and the pile squares up if that was the last. */
function useLanding(landed: number | undefined, loose: boolean, stacked: boolean) {
  const [arriving, setArriving] = useState<number | null>(null)
  const [looseShown, setLooseShown] = useState(loose)
  const last = useRef(landed)
  const piece = useRef<HTMLSpanElement>(null)
  const flying = useRef(false)
  useLayoutEffect(() => {
    const before = last.current
    last.current = landed
    if (landed == null || before == null || landed <= before || !stacked) return
    if (calm() || typeof Element === 'undefined' || !('animate' in Element.prototype)) return
    flying.current = true
    setArriving(landed)
  }, [landed, stacked])
  useEffect(() => {
    if (!flying.current) setLooseShown(loose)
  }, [loose, arriving])
  useLayoutEffect(() => {
    const el = piece.current
    if (arriving == null || !el) return
    const a = el.animate(
      [
        { opacity: 0, transform: 'translate(26px,-34px) rotate(5deg)' },
        { opacity: 1, offset: 0.35 },
        { opacity: 1, transform: 'translate(7px,-7px) rotate(1deg)' },
      ],
      { duration: 360, easing: 'cubic-bezier(.2,.8,.2,1)' },
    )
    a.onfinish = () => {
      flying.current = false
      setArriving(null)
    }
    return () => {
      a.onfinish = null
      a.cancel()
      flying.current = false
    }
  }, [arriving])
  return { arriving, looseShown: arriving == null && !flying.current ? loose : looseShown, piece }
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
export function Preview({ kind, face, size, count = 1, loose = false, asTaken = false, arrive, landed, run, t }: PreviewProps) {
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
        {/* White paper under the picture: what floats over it, such as the phone's dock, reads that colour to stay readable. */}
        {src ? <img className="ed-pg ed-img ef-look-light" src={src} alt="" loading="lazy" decoding="async" draggable={false} /> : null}
        {/* A file the server makes no picture of (a PDF) shows its kind's outline on white paper, in the dark too. */}
        {!src ? <svg className="ed-pg ed-img ef-look-light" viewBox={SHAPE_VIEWBOX[k.shape]} preserveAspectRatio="none" dangerouslySetInnerHTML={{ __html: outlineOf(kind) }} /> : null}
        {face.is === 'waiting' ? <span className="ed-veil" /> : null}
        {face.is === 'reading' ? <span className="ed-veil" style={{ top: `${Math.max(0, Math.min(100, face.progress))}%` }} /> : null}
      </span>
    )
  }
  const n = edgesFor(count)
  const { arriving, looseShown, piece } = useLanding(landed, loose, n > 0)
  if (!n) return leaf
  /* An unfinished set leans the same amount to the eye at any size: more on a small stack, less on a large one. */
  const lean = Math.max(1.8, Math.min(4.4, 380 / b.w)).toFixed(1)
  const backs = []
  const backClass = `ed-back${face.is === 'blank' ? ' blank' : ''}${card}`
  if (arriving != null) backs.push(<span key={`in${arriving}`} ref={piece} className={backClass} style={{ '--i': n } as CSSProperties} />)
  for (let i = n; i > 0; i--) backs.push(<span key={i} className={backClass} style={{ '--i': i } as CSSProperties} />)
  return (
    <span className={`ed-pile${looseShown ? ' loose' : ''}`} style={{ '--lean': `${lean}deg` } as CSSProperties}>
      {backs}
      {leaf}
    </span>
  )
}
