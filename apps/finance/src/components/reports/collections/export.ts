/** The Collections file: the rows of the screen, in the screen's own words and figures. */
import { csvCell } from '@edforge/ui/csv'

export type Block = readonly (readonly (string | number)[])[]

/** A blank line between blocks; the mark at the start keeps a spreadsheet from misreading Nepali. */
export const collectionsCsv = (blocks: readonly Block[]): string =>
  '\ufeff' + blocks.filter((b) => b.length > 0).map((b) => b.map((r) => r.map(csvCell).join(',')).join('\n')).join('\n\n')
