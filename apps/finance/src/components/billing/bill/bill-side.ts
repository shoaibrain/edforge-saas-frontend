import type { FeeGroup } from '../../../lib/finance'
import type { CatalogFee } from '../generate-invoice/catalog'
import type { CustomLine } from '../generate-invoice/types'
import type { PaperLine } from './BillPreview'

/** What the person chose on the page, shared by the one-student and many-student sides. */
export interface BillChoices {
  ticked: ReadonlySet<string>
  discounts: Readonly<Record<string, { amount: string; reason: string }>>
  oneOffs: readonly CustomLine[]
}

export interface SideRow {
  row: CatalogFee
  group: FeeGroup
  reach?: string
  blocked?: string
}

export interface MakeOptions {
  issue: boolean
  override?: { reason: string }
  onMade?: (settled: number) => void
}

/** One side of the page: the fee rows, the price, and how a label is made. */
export interface BillSide {
  rows: SideRow[]
  loading: boolean
  checking: boolean
  total: number
  lines: PaperLine[]
  blocked: string | null
  /**
   * One student's side issues as it makes and may override an agreement; the
   * many-student side only drafts. `onMade` hears how many students each
   * finished group settled, for the progress sheet.
   */
  make: (label: string, how: MakeOptions) => Promise<{ created: number; skipped: number; failed: number; invoiceIds: string[] }>
}
