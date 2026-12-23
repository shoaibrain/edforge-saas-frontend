import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { CircleAlert } from 'lucide-react'
import { cn } from '../../utils'
import { useIsPhone } from '../../hooks/useBreakpoint'
import { useMediaQuery } from '../../hooks/useMediaQuery'

export type SaveBarState = 'changed' | 'saving' | 'error' | 'offline' | 'saved'

export interface SaveBarProps {
  /**
   * `changed`: the summary beside the button that names the result.
   * `saving`: the button turns busy and refuses a second tap.
   * `error`: one line in the danger colour beside the button, which retries.
   * `offline`: the change is kept on this device and sends by itself.
   * `saved`: the bar goes away (the page shows its toast).
   */
  state: SaveBarState
  /** The bold first line, e.g. "2 changes". */
  summary?: ReactNode
  /** The quieter second line, e.g. "Time zone, week starts". */
  detail?: ReactNode
  /** What the button does, e.g. "Save changes". */
  action: string
  /** The busy label, e.g. "Saving". */
  busyLabel?: string
  /** The failed save, said beside the button (FR-4): what didn't happen, then what that means, e.g. { what: "Couldn't add 7 C.", rest: 'Nothing was saved.' }. */
  error?: { what: ReactNode; rest?: ReactNode }
  /** The retry button. @default 'Try again' */
  retryLabel?: string
  /** The offline sentence. Kit default when left out. */
  offlineText?: ReactNode
  /** The offline button, e.g. "Save when back online". Defaults to `action`. */
  offlineAction?: string
  onAction: () => void
  /** Why the button can't run yet, e.g. "Give it a title to add it." The button stays filled and refuses the tap. */
  blocked?: ReactNode
  /** A quiet text button before the filled one, e.g. "Save as draft". */
  quiet?: { label: string; onPress: () => void }
  /** The way out (Cancel, Back) that the touch frame moves into the bar. */
  lead?: ReactNode
  className?: string
}

type Device = 'phone' | 'ipad' | 'desktop'

function useDevice(): Device {
  const phone = useIsPhone()
  const touch = useMediaQuery('(hover: none) and (pointer: coarse)')
  return phone ? 'phone' : touch ? 'ipad' : 'desktop'
}

function useKeyboardLift(): number {
  const [lift, setLift] = useState(0)
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const read = () => setLift(Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)))
    read()
    vv.addEventListener('resize', read)
    vv.addEventListener('scroll', read)
    return () => {
      vv.removeEventListener('resize', read)
      vv.removeEventListener('scroll', read)
    }
  }, [])
  return lift
}

/** The bar spans the content pane only, never the sidebar. */
function usePaneLeft(bar: React.RefObject<HTMLElement | null>, shown: boolean): number | null {
  const [left, setLeft] = useState<number | null>(null)
  useLayoutEffect(() => {
    if (!shown) return
    const pane = bar.current?.closest('#main-content') ?? document.getElementById('main-content')
    const read = () => {
      const r = pane?.getBoundingClientRect()
      setLeft(r && r.width > 0 ? Math.round(r.left) : null)
    }
    read()
    window.addEventListener('resize', read)
    const observer = pane && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(read) : null
    if (pane) observer?.observe(pane)
    return () => {
      window.removeEventListener('resize', read)
      observer?.disconnect()
    }
  }, [bar, shown])
  return left
}

const ERROR = { what: "Couldn't save it.", rest: 'Nothing was saved.' }
const OFFLINE_TEXT = "You're offline. It's kept on this device and sends when you're back."

/**
 * The save bar of a settings page or task (the kit's `.savebar`, BB-2): a flat
 * bar along the bottom under a scroll edge, the summary beside one filled button
 * that names the result. A failed save is one danger line beside that button,
 * and the button retries (FR-4). Render `<SaveBarRoom />` at the end of the page
 * so the last row is never covered.
 */
export function SaveBar({
  state,
  summary,
  detail,
  action,
  busyLabel = 'Saving',
  error = ERROR,
  retryLabel = 'Try again',
  offlineText = OFFLINE_TEXT,
  offlineAction,
  onAction,
  blocked,
  quiet,
  lead,
  className,
}: SaveBarProps) {
  const ref = useRef<HTMLDivElement>(null)
  const device = useDevice()
  const shown = state !== 'saved'
  const left = usePaneLeft(ref, shown)
  const lift = useKeyboardLift()
  if (!shown) return null

  const busy = state === 'saving'
  const refused = busy || (state === 'changed' && blocked !== undefined && blocked !== null && blocked !== false)
  const style: CSSProperties = {}
  if (device === 'desktop' && left !== null) style.left = left
  if (lift > 0) style.bottom = lift

  const label = state === 'error' ? retryLabel : state === 'offline' ? (offlineAction ?? action) : busy ? busyLabel : action

  return (
    <div ref={ref} className={cn('ef-savebar', className)} data-device={device} data-state={state} data-kb={lift > 0 ? '' : undefined} style={style}>
      {lead}
      {state === 'error' ? (
        <p className={cn('sum sum-bad', device === 'phone' && 'ef-glass')} role="alert">
          <CircleAlert aria-hidden="true" />
          <span>
            <b>{error.what}</b>
            {error.rest ? <> {error.rest}</> : null}
          </span>
        </p>
      ) : state === 'offline' ? (
        <p className="sum" role="status">
          {offlineText}
        </p>
      ) : refused && !busy ? (
        <p className="sum" aria-live="polite">
          {blocked}
        </p>
      ) : summary !== undefined || detail !== undefined ? (
        <p className="sum" aria-live="polite">
          {summary !== undefined && <b>{summary}</b>}
          {detail !== undefined && <small>{detail}</small>}
        </p>
      ) : null}
      {quiet && (
        <button type="button" className="ef-sbtn plain" onClick={quiet.onPress}>
          {quiet.label}
        </button>
      )}
      <button
        type="button"
        className="ef-sbtn filled"
        aria-busy={busy || undefined}
        aria-disabled={refused || undefined}
        onClick={() => {
          if (!refused) onAction()
        }}
      >
        {busy && <span className="ef-spin" aria-hidden />}
        {label}
      </button>
    </div>
  )
}

/** Room at the end of the page for the save bar. */
export function SaveBarRoom() {
  return <div aria-hidden className="ef-savebar-room" />
}
