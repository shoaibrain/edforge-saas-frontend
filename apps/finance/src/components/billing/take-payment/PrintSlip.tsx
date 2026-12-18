/**
 * Prints the counter's slip on this device (F-5b): taken offline there is no
 * receipt PDF from the server yet, so the paper beside the form is what the
 * family takes home. While it is mounted only the slip prints.
 */
import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { ReceiptPaper, type ReceiptPaperProps } from './ReceiptSide'

const PRINT_ONLY_SLIP = '@media print{body>*:not([data-print-slip]){display:none!important}[data-print-slip]{display:block!important}}'

export function PrintSlip({ slip, onDone }: { slip: ReceiptPaperProps; onDone: () => void }) {
  const done = useRef(onDone)
  done.current = onDone
  // Once per mount: a re-render while the print dialog is up must not print again.
  useEffect(() => {
    const after = () => done.current()
    window.addEventListener('afterprint', after, { once: true })
    window.print()
    return () => window.removeEventListener('afterprint', after)
  }, [])
  return createPortal(
    <div data-print-slip="" className="hidden p-6">
      <style>{PRINT_ONLY_SLIP}</style>
      <ReceiptPaper {...slip} />
    </div>,
    document.body,
  )
}
