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

/** One side of the page: the fee rows, the price, and how a label is made. */
export interface BillSide {
  rows: SideRow[]
  loading: boolean
  checking: boolean
  total: number
  lines: PaperLine[]
  blocked: string | null
  /** `onMade` hears how many invoices each finished group made, for the progress sheet. */
  make: (label: string, issue: boolean, override?: { reason: string }, onMade?: (created: number) => void) => Promise<{ created: number; skipped: number; failed: number; invoiceIds: string[] }>
}
