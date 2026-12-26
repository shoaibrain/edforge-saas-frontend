/**
 * The phone's line under a payment's name (board F2), the Payments ListSpec's
 * `meta` card slot upright.
 */
/** A part of the line with no text of its own: blank, or only separators (a blank section, backend #1612). */
const clean = (text?: string | null) => (text ?? '').replace(/^[\s·]+|[\s·]+$/g, '')

/**
 * Board F2's line under a payment: grade · receipt · method (· flags). The
 * method never shrinks, so it always shows (#777 QA 4). When the line is too
 * long the receipt number gives way first, then the flags, and the grade
 * last, so grade and method stay readable in a 343 px row (#777 A-3). A part
 * with no text is left out with its separator, so the line never ends in, or
 * holds, an empty "· ". Each later part carries its separator in front, in
 * `whitespace-pre`, which a flex item would otherwise trim.
 */
export function PaymentLine({ grade, receipt, method, flags }: { grade?: string; receipt?: string | null; method: string; flags: string }) {
  const sep = ' · '
  const fit = 'min-w-0 overflow-hidden text-ellipsis whitespace-pre'
  const parts = [
    { part: 'grade', text: clean(grade), className: `${fit} shrink` },
    { part: 'receipt', text: clean(receipt), className: `${fit} shrink-[1000]` },
    { part: 'method', text: clean(method), className: 'flex-none whitespace-pre' },
    { part: 'flags', text: clean(flags), className: `${fit} shrink-[100]` },
  ].filter((p) => p.text)
  return (
    <span className="flex min-w-0 @max-[10rem]:flex-wrap @max-[10rem]:*:whitespace-normal @max-[10rem]:*:break-words">
      {parts.map((p, i) => (
        <span key={p.part} data-part={p.part} className={p.className}>
          {i > 0 ? sep : ''}
          {p.text}
        </span>
      ))}
    </span>
  )
}
