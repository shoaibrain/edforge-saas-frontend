import type { ReactNode } from 'react'
import { ImportNumberContext, type FormatNumber } from './number'

/**
 * Counts in the kit follow the tenant's number format: the page passes the
 * tenant formatter (lakh/crore or millions) once, here.
 */
export function ImportNumberFormat({ format, children }: { format: FormatNumber; children: ReactNode }) {
  return <ImportNumberContext.Provider value={format}>{children}</ImportNumberContext.Provider>
}
