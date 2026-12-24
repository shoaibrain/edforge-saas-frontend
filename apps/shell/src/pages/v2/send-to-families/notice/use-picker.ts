import { useRef, useState } from 'react'

/** Holds which picker is open and the chip it opens beside. */
export function usePicker<T extends string>() {
  const [open, setOpen] = useState<{ which: T; anchor: HTMLElement | null } | null>(null)
  const last = useRef<HTMLElement | null>(null)
  return {
    open,
    show: (which: T, anchor: HTMLElement | null) => {
      last.current = anchor
      setOpen({ which, anchor })
    },
    close: () => {
      setOpen(null)
      last.current?.focus({ preventScroll: true })
    },
  }
}
