/**
 * What Print puts on paper: the same rows as the file, as plain tables. It sits
 * outside the app's frame, so no sidebar, search or scroll box reaches the page.
 */
import { createPortal } from 'react-dom'
import type { Block } from './export'

export function PrintSheet({ blocks }: { blocks: readonly Block[] }) {
  return createPortal(
    <div data-print-sheet="" className="hidden text-xs print:block">
      <style>{'@media print { body > :not([data-print-sheet]) { display: none !important; } [data-print-sheet] { color: black; } [data-print-sheet] tr:first-child { font-weight: 600; } @page { margin: 14mm; } }'}</style>
      {blocks
        .filter((block) => block.length > 0)
        .map((block, i) => (
          <table key={i} className="mb-4 w-full border-collapse">
            <tbody>
              {block.map((row, r) => (
                <tr key={r}>
                  {row.map((cell, x) => (
                    <td key={x} colSpan={row.length === 1 ? 4 : 1} className="border-b py-1 pr-3 align-top">
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        ))}
    </div>,
    document.body,
  )
}
