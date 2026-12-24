/**
 * One table sheet per role (DT-6): each persona who reads a list gets its own
 * sheet, written for what that persona acts on. A column is never hidden with
 * CSS to make one sheet serve two roles. A persona with no sheet gets the one
 * no-access pattern, never an empty table.
 */
import type { ReactNode } from 'react'
import { NoAccess, type NoAccessProps } from '../states/NoAccess'
import type { TableSheet } from './sheet'

/** The sheets of one list, by persona. A persona left out cannot open the list. */
export type RoleSheets<Row, P extends string = string> = Readonly<Partial<Record<P, TableSheet<Row>>>>

/**
 * The sheet for whoever is signed in. `personas` is the user's personas at the active school, the strongest
 * first (the rights package's `usePersonas`); the first one with a sheet wins.
 */
export function sheetFor<Row, P extends string>(sheets: RoleSheets<Row, P>, personas: readonly P[]): TableSheet<Row> | undefined {
  for (const p of personas) {
    const s = sheets[p]
    if (s) return s
  }
  return undefined
}

export interface RoleTableProps<Row, P extends string> {
  sheets: RoleSheets<Row, P>
  personas: readonly P[]
  /** Draws the list with the persona's sheet. */
  children: (sheet: TableSheet<Row>) => ReactNode
  /** The refused list's words ("You can't open the student list"). */
  noAccess?: NoAccessProps
}

/** The list for the signed-in persona, or NoAccess for a persona the list has no sheet for. */
export function RoleTable<Row, P extends string>({ sheets, personas, children, noAccess }: RoleTableProps<Row, P>) {
  const sheet = sheetFor(sheets, personas)
  return sheet ? <>{children(sheet)}</> : <NoAccess {...noAccess} />
}

