import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'

export interface DropOptions {
  /** The page that takes files: a drag counts only while it is on the page. */
  root: RefObject<HTMLElement | null>
  /** Only the named places take a file (an outline, a bus's papers); with none, a new outline stands first on the shelf. */
  only?: boolean
  /** The places that take a file, by selector; each carries data-doc. Default: a blank tile. */
  places?: string
  /** While true, a drag is let pass (another sheet is open, or the page is in a state that takes nothing). */
  off?(): boolean
  /** The files dropped, and the place's data-doc when one took them. */
  onPut(files: File[], doc?: string): void
}

export interface DropState {
  /** Files are being held over the page. */
  dropping: boolean
  /** How many. */
  count: number
  /** The place under the pointer (its data-doc), or 'spot' for the new outline, or null. */
  aimed: string | null
}

/**
 * Files dragged in from the computer, or from another app on an iPad (kit EdDoc.Drop, design 2.0.2).
 * Where places have names the one under the pointer takes the file; anywhere else the new outline (DropSpot) does.
 */
export function useDrop({ root, only, places = '.ed-doc.is-blank', off, onPut }: DropOptions): DropState & { hint(count: number, doc?: string): void } {
  const [state, setState] = useState<DropState>({ dropping: false, count: 0, aimed: null })
  const live = useRef({ only, places, off, onPut })
  live.current = { only, places, off, onPut }
  useEffect(() => {
    const aimAt = (target: EventTarget | null) => {
      const el = target instanceof Element ? target.closest<HTMLElement>(live.current.places) : null
      const doc = el && root.current?.contains(el) ? (el.dataset.doc ?? null) : null
      return doc ?? (live.current.only ? null : 'spot')
    }
    let deep = 0
    let open = false
    const files = (e: DragEvent) => !!root.current?.isConnected && !!e.dataTransfer && [...e.dataTransfer.types].includes('Files')
    const shut = () => {
      deep = 0
      open = false
      setState({ dropping: false, count: 0, aimed: null })
    }
    const enter = (e: DragEvent) => {
      if (!files(e)) return
      deep++
      if (live.current.off?.()) return
      open = true
      const aimed = aimAt(e.target)
      setState((s) => ({ dropping: true, count: e.dataTransfer?.items.length ?? s.count, aimed }))
    }
    const over = (e: DragEvent) => {
      if (!files(e)) return
      e.preventDefault()
      if (e.dataTransfer) e.dataTransfer.dropEffect = open ? 'copy' : 'none'
      if (!open) return
      const aimed = aimAt(e.target)
      setState((s) => (s.aimed === aimed ? s : { ...s, aimed }))
    }
    const leave = (e: DragEvent) => {
      if (files(e) && --deep <= 0) shut()
    }
    const drop = (e: DragEvent) => {
      if (!files(e)) return
      e.preventDefault()
      const was = open
      const aimed = was ? aimAt(e.target) : null
      const list = [...(e.dataTransfer?.files ?? [])]
      shut()
      const doc = aimed && aimed !== 'spot' ? aimed : undefined
      if (was && (doc || !live.current.only)) live.current.onPut(list, doc)
    }
    addEventListener('dragenter', enter)
    addEventListener('dragover', over)
    addEventListener('dragleave', leave)
    addEventListener('drop', drop)
    return () => {
      removeEventListener('dragenter', enter)
      removeEventListener('dragover', over)
      removeEventListener('dragleave', leave)
      removeEventListener('drop', drop)
    }
  }, [root])
  const hint = useCallback((count: number, doc?: string) => setState({ dropping: true, count, aimed: doc ?? (live.current.only ? null : 'spot') }), [])
  return { ...state, hint }
}
