/**
 * EdForge's own place glyphs (DK-14): each place is drawn as a thing from a
 * school's day, not a stock symbol, and looks the same in the dock, the
 * sidebar and the rail. Today is the school house, Academics the exercise
 * book, People a grown-up with a child, Finance the fee receipt with its
 * stamp, Accounts the thaili (the cloth money pouch), and so on.
 *
 * 24 grid, 1.7 line, round ends. Drawn in line at rest; where you are
 * (`on`), the glyph fills with ink and its details are cut out of the fill,
 * crossfading as the lens arrives. Ported from the design kit's `GLY` and
 * `glyph()` (ds 1797531247-0fcb).
 *
 * Parts: b = body (fills), i = details cut from the body, o = open lines,
 * k = a shape behind the body, f = a shape in front with fi cut from it.
 */
import { useId, type ReactElement } from 'react'
import { cn } from '../../utils'

interface GlyphParts {
  b: ReactElement
  i?: ReactElement
  o?: ReactElement
  k?: ReactElement
  f?: ReactElement
  fi?: ReactElement
}

const GLY = {
  today: { b: <path d="M5 9.6 12 4.3l7 5.3V20H5Z" />, i: <path d="M10 20v-3.2a2 2 0 0 1 4 0V20" />, o: <path d="M2.8 11.3 12 4.3l9.2 7" /> },
  academics: { b: <rect x="5" y="3" width="14" height="18" rx="2" />, i: <><path d="M8.6 3v18" /><rect x="11.4" y="7" width="5" height="3.4" rx=".8" /></> },
  people: { b: <><circle cx="9" cy="7.4" r="3.1" /><path d="M3.4 20v-1.1a5.6 5.6 0 0 1 11.2 0V20Z" /></>, k: <><circle cx="17.5" cy="10.8" r="2.3" /><path d="M14.4 20v-.9a3.6 3.6 0 0 1 7.2 0V20Z" /></> },
  finance: { b: <path d="M6 3h12v18l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5L6 21Z" />, i: <><path d="M9 7.4h6M9 10.8h3.4" /><circle cx="14" cy="15.1" r="2" /></> },
  classes: { b: <rect x="3" y="4" width="18" height="11.4" rx="1.6" />, i: <path d="M6.8 8.3h6.4M6.8 11.5h3.6" />, o: <path d="M8 15.4 6.2 21M16 15.4l1.8 5.6" /> },
  students: { b: <rect x="5" y="5" width="14" height="16" rx="2.2" />, i: <><path d="M10.4 8.3h3.2M8.6 17.6h6.8" /><circle cx="12" cy="12.6" r="2.1" /></>, o: <path d="M12 2.2V5" /> },
  calendar: { b: <rect x="4" y="5.6" width="16" height="15.4" rx="2" />, i: <><path d="M4 9.9h16M8.2 13.7h.01M12 13.7h.01M8.2 17.3h.01M12 17.3h.01" /><circle cx="15.8" cy="15.5" r="1.9" /></>, o: <path d="M9.4 5.6 12 3l2.6 2.6" /> },
  payments: { b: <rect x="3" y="8" width="15" height="10" rx="1.4" />, i: <circle cx="10.5" cy="13" r="2.1" />, o: <path d="M7 6.2V5.2A1.2 1.2 0 0 1 8.2 4h11.6A1.2 1.2 0 0 1 21 5.2v7.6a1.2 1.2 0 0 1-1.2 1.2h-.6" /> },
  invoices: { b: <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z" />, i: <path d="M14 3v5h5M8.4 11.6h5.4M8.4 15h2.6" />, f: <circle cx="17" cy="17.3" r="3.7" />, fi: <path d="M17 15.5v2.1h1.6" /> },
  accounts: { b: <path d="M9.3 9C6.1 10.6 4 13.4 4 16.1 4 19.2 7.6 21 12 21s8-1.8 8-4.9c0-2.7-2.1-5.5-5.3-7.1Z" />, i: <path d="M10 13.6h4" />, o: <path d="M9.3 9 7.7 4.9c2.8-1 5.8-1 8.6 0L14.7 9M8.8 9h6.4" /> },
  visits: { b: <rect x="3" y="7" width="18" height="13" rx="2.2" />, i: <path d="M12 10.6v6M9 13.6h6" />, o: <path d="M9 7V5.6A1.6 1.6 0 0 1 10.6 4h2.8A1.6 1.6 0 0 1 15 5.6V7" /> },
  messages: { b: <path d="M6 3h9l4 4v9.5a2 2 0 0 1-2 2h-5.2L7.6 21.5v-3H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z" />, i: <path d="M15 3v4h4M7.6 9.6h6.6M7.6 13h4.4" /> },
  overview: { b: <><circle cx="6" cy="6.5" r="1.9" /><circle cx="6" cy="12" r="1.9" /><circle cx="6" cy="17.5" r="1.9" /></>, o: <path d="M6 8.4v1.7M6 13.9v1.7M10.5 6.5h9M10.5 12h6M10.5 17.5h7.5" /> },
  staff: { b: <><circle cx="8.6" cy="8" r="3" /><path d="M3.2 20v-1.2a5.4 5.4 0 0 1 10.8 0V20Z" /></>, k: <><circle cx="15.6" cy="7.4" r="2.8" /><path d="M10.6 20v-1.4a5 5 0 0 1 10 0V20Z" /></> },
  leave: { b: <rect x="3" y="5" width="18" height="16" rx="2" />, i: <><path d="M3 10h18" /><rect x="6.2" y="13.4" width="11.6" height="3.6" rx="1.8" /></>, o: <path d="M8 3v3.4M16 3v3.4" /> },
  attendance: { b: <rect x="4" y="3" width="16" height="18" rx="2" />, i: <path d="m7.4 8 1.3 1.3L11 7M13.2 8.2h3.6m-9.4 4.6 1.3 1.3 2.3-2.3M13.2 13h3.6M9.2 17.6h.01M13.2 17.6h3.6" /> },
  exams: { b: <rect x="4" y="3" width="12" height="17" rx="1.6" />, i: <path d="M7 7.4h6M7 10.8h6M7 14.2h2.6" />, f: <path d="m19.2 8.6 1.9 1.9-7.2 7.2-2.7.8.8-2.7Z" /> },
  settings: { b: <><circle cx="8" cy="7" r="2.3" /><circle cx="15.5" cy="12" r="2.3" /><circle cx="9.5" cy="17" r="2.3" /></>, o: <path d="M3.5 7h2.2M10.3 7h10.2M3.5 12h9.7M17.8 12h2.7M3.5 17h3.7M11.8 17h8.7" /> },
  // Places design v2.0's navigation adds (places/nav.json), drawn the same way (kit shell.js, after GLY): the till at
  // the counter, the made bed, the room door, the moon with the evening's tick, the school bus, its wheel.
  'n-counter': { b: <rect x="3" y="13" width="18" height="7.4" rx="1.6" />, i: <path d="M10 16.7h4" />, o: <path d="M5.4 13 7 7.6h10l1.6 5.4M10 7.6V4.4h6.4" /> },
  'n-care': { b: <path d="M3 17.4v-4.2a1.9 1.9 0 0 1 1.9-1.9h14.2a1.9 1.9 0 0 1 1.9 1.9v4.2Z" />, i: <path d="M3 14.4h18" />, o: <path d="M5.2 11.3V7.5A1.5 1.5 0 0 1 6.7 6h10.6a1.5 1.5 0 0 1 1.5 1.5v3.8M3 20v-2.6M21 20v-2.6" /> },
  'n-rooms': { b: <rect x="6" y="3" width="12" height="18" rx="1.4" />, i: <><path d="M9.4 6.6h5.2v3.6H9.4Z" /><path d="M14.6 13.6h.01" /></>, o: <path d="M3 21h18" /> },
  'n-night': { b: <path d="M20.2 13.8A8.2 8.2 0 1 1 10.2 3.8a6.5 6.5 0 0 0 10 10Z" />, i: <path d="m7.8 14.2 1.8 1.8 3.2-3.4" /> },
  'n-trips': { b: <rect x="4" y="4" width="16" height="13.4" rx="2.2" />, i: <path d="M4 11h16M12 4v7M8 14.3h.01M16 14.3h.01" />, o: <path d="M7.4 17.4V20M16.6 17.4V20" /> },
  'n-drive': { b: <circle cx="12" cy="12" r="8.8" />, i: <><circle cx="12" cy="12" r="2.3" /><path d="M3.6 10.4c2-.7 4-1.1 6.2-1.2M20.4 10.4c-2-.7-4-1.1-6.2-1.2M12 14.3v6.3" /></> },
} satisfies Record<string, GlyphParts>

export type PlaceGlyphId = keyof typeof GLY | 'fees'

const PARTS: Record<string, GlyphParts> = { ...GLY, fees: GLY.finance }

/** True when EdForge draws its own glyph for this place id. */
export function hasPlaceGlyph(id: string): id is PlaceGlyphId {
  return id in PARTS
}

/** A cut-out: the shape in black, widened by `width`, over a white mask. */
function Cut({ shape, width }: { shape?: ReactElement; width: number }) {
  return shape ? (
    <g fill="black" stroke="black" strokeWidth={width} strokeLinejoin="round">
      {shape}
    </g>
  ) : null
}

/** A detail line cut out of a fill. */
function Line({ shape }: { shape?: ReactElement }) {
  return shape ? (
    <g fill="none" stroke="black" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
      {shape}
    </g>
  ) : null
}

function Mask({ id, children }: { id: string; children: ReactElement | ReactElement[] | null }) {
  return (
    <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">
      <rect width="24" height="24" fill="white" />
      {children}
    </mask>
  )
}

export interface PlaceGlyphProps {
  /** The place id (`today`, `academics`, `payments`, …). */
  id: PlaceGlyphId
  /** Where you are: the filled form. */
  on?: boolean
  className?: string
}

/**
 * One place glyph. Both forms are drawn and crossfade on `data-on`, so the
 * fill arrives with the lens instead of popping.
 */
export function PlaceGlyph({ id, on = false, className }: PlaceGlyphProps) {
  const s = PARTS[id]
  const u = useId().replace(/:/g, '')
  const url = (n: string) => `url(#${u}${n})`
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" data-on={on || undefined} className={cn('ef-dg', className)}>
      <defs>
        <Mask id={`${u}k`}><Cut shape={s.b} width={4.4} /></Mask>
        <Mask id={`${u}r`}><Cut shape={s.f} width={4.4} /></Mask>
        <Mask id={`${u}o`}>
          <Line shape={s.i} />
          <Cut shape={s.f} width={4.4} />
        </Mask>
        <Mask id={`${u}f`}><Line shape={s.fi} /></Mask>
      </defs>
      <g className="ef-dg-rest">
        {s.k && <g mask={url('k')} className="ef-dg-l">{s.k}</g>}
        <g mask={url('r')} className="ef-dg-l">
          {s.b}
          {s.i}
        </g>
        {s.f && (
          <g className="ef-dg-l">
            {s.f}
            {s.fi}
          </g>
        )}
        {s.o && <g className="ef-dg-l">{s.o}</g>}
      </g>
      <g className="ef-dg-on">
        {s.k && <g mask={url('k')} className="ef-dg-f">{s.k}</g>}
        <g mask={url('o')} className="ef-dg-f">{s.b}</g>
        {s.f && <g mask={url('f')} className="ef-dg-f">{s.f}</g>}
        {s.o && <g className="ef-dg-l">{s.o}</g>}
      </g>
    </svg>
  )
}
