/**
 * The confirmation with Undo (kit .toast, EdShell.toast): one glass pill at the
 * bottom centre with a check, the sentence and, when the change can be taken
 * back, Undo with a line that drains until it can't. One at a time: a new one
 * replaces the last. It never takes focus; hovering or focusing it holds the
 * time, Escape inside it closes it, and the sentence is read out politely.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { Check, Undo2 } from 'lucide-react'
import { useIsPhone } from '../../hooks/useBreakpoint'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { useHigLabels } from './labels'

export interface HigToastOptions {
  message: string
  /** Said after the message, in the same line. */
  description?: string
  /** Offer Undo; called when tapped. */
  onUndo?: () => void
  /** @default 4000 ms, 6000 ms with Undo (the kit's drain). */
  duration?: number
}

interface Shown extends HigToastOptions {
  id: number
  undoLabel: string
  ms: number
}

let shown: Shown | null = null
let nextId = 1
let hosts = 0
let autoHost: HTMLElement | null = null
const listeners = new Set<() => void>()

function set(next: Shown | null) {
  shown = next
  listeners.forEach((l) => l())
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => listeners.delete(l)
}

/** Closes the toast with this id, if it is still the one showing. */
export function dismissHigToast(id: number): void {
  if (shown?.id === id) set(null)
}

/** Shows the confirmation; returns its id so a caller can close it. */
export function showHigToast(options: HigToastOptions, undoLabel = 'Undo'): number {
  const id = nextId++
  const next: Shown = { ...options, id, undoLabel, ms: options.duration ?? (options.onUndo ? 6000 : 4000) }
  if (hosts === 0 && typeof document !== 'undefined' && !autoHost) {
    // No <HigToaster /> on the page: give it one, then show the toast a frame later so its
    // live region is already in place and the sentence is read out.
    autoHost = document.createElement('div')
    document.body.appendChild(autoHost)
    createRoot(autoHost).render(<HigToaster />)
    setTimeout(() => set(next), 50)
    return id
  }
  set(next)
  return id
}

/** `show` with the Undo label in the user's language. */
export function useHigToast(): (options: HigToastOptions) => number {
  const labels = useHigLabels()
  return useCallback((options: HigToastOptions) => showHigToast(options, labels.undo), [labels.undo])
}

type Device = 'phone' | 'ipad' | 'desktop'

function useDevice(): Device {
  const phone = useIsPhone()
  const touch = useMediaQuery('(hover: none) and (pointer: coarse)')
  return phone ? 'phone' : touch ? 'ipad' : 'desktop'
}

/** On a desktop the pill centres on the page pane, not the window (the kit's 50% + half the sidebar). */
function usePaneCentre(on: boolean): number | null {
  const [centre, setCentre] = useState<number | null>(null)
  useLayoutEffect(() => {
    if (!on) return
    const read = () => {
      const r = document.getElementById('main-content')?.getBoundingClientRect()
      setCentre(r && r.width > 0 ? Math.round(r.left + r.width / 2) : null)
    }
    read()
    window.addEventListener('resize', read)
    return () => window.removeEventListener('resize', read)
  }, [on])
  return centre
}

/** Where the confirmation shows. The app mounts one; without one, the first toast adds it. */
export function HigToaster() {
  const current = useSyncExternalStore(subscribe, () => shown, () => null)
  useEffect(() => {
    hosts++
    return () => {
      hosts--
    }
  }, [])
  return createPortal(
    <div role="status" aria-live="polite" aria-atomic="true">
      {current && <Pill key={current.id} toast={current} />}
    </div>,
    document.body,
  )
}

function Pill({ toast }: { toast: Shown }) {
  const device = useDevice()
  const centre = usePaneCentre(device === 'desktop')
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const paused = hovered || focused
  const inside = useRef(false)
  const cameFrom = useRef<HTMLElement | null>(null)

  // Closing with focus inside (Escape, or Undo from the keyboard) sends focus back where it came from.
  useLayoutEffect(
    () => () => {
      if (!inside.current) return
      const back = cameFrom.current?.isConnected ? cameFrom.current : document.getElementById('main-content')
      if (back && !back.hasAttribute('tabindex') && back.id === 'main-content') back.setAttribute('tabindex', '-1')
      back?.focus({ preventScroll: true })
    },
    [],
  )
  const left = useRef(toast.ms)
  const started = useRef(0)

  useEffect(() => {
    if (paused) return
    started.current = Date.now()
    const t = setTimeout(() => dismissHigToast(toast.id), left.current)
    return () => {
      clearTimeout(t)
      left.current -= Date.now() - started.current
    }
  }, [paused, toast.id])

  const style: CSSProperties = {}
  if (device === 'desktop' && centre !== null) style.left = centre

  return (
    <div
      className="ef-toast ef-glass"
      data-device={device}
      data-paused={paused ? '' : undefined}
      style={style}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocus={(e) => {
        if (!inside.current) cameFrom.current = e.relatedTarget instanceof HTMLElement ? e.relatedTarget : null
        inside.current = true
        setFocused(true)
      }}
      onBlur={(e) => {
        if (e.currentTarget.contains(e.relatedTarget as Node | null)) return
        inside.current = false
        setFocused(false)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') dismissHigToast(toast.id)
      }}
    >
      <Check aria-hidden />
      <span>{toast.description ? `${toast.message} ${toast.description}` : toast.message}</span>
      {toast.onUndo && (
        <>
          <button
            type="button"
            className="ef-btn plain"
            onClick={() => {
              dismissHigToast(toast.id)
              toast.onUndo?.()
            }}
          >
            <Undo2 aria-hidden />
            {toast.undoLabel}
          </button>
          <span className="ef-toast-drain" aria-hidden>
            <i style={{ animationDuration: `${toast.ms}ms` }} />
          </span>
        </>
      )}
    </div>
  )
}
