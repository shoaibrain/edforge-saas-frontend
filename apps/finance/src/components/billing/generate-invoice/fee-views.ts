import type { FeeStructure } from '@edforge/types'
import type { CatalogFee } from './catalog'
import { AD_HOC_FEE_TYPES } from './types'

type Translate = (key: string, options?: Record<string, unknown>) => string

const TYPE_ORDER: ReadonlyArray<string> = [...AD_HOC_FEE_TYPES, 'custom']

export const typeLabel = (fee: FeeStructure, t: Translate) =>
  t(`feeStructure.types.${fee.feeType ?? 'custom'}`, { defaultValue: fee.feeType ?? '' })

export const frequencyLabel = (fee: FeeStructure, t: Translate) =>
  t(`feeStructure.frequencies.${fee.frequency}`, { defaultValue: fee.frequency })

/** Under its type's heading: "Monthly · bills one month". */
export function rowMeta(fee: FeeStructure, t: Translate): string {
  const parts = [frequencyLabel(fee, t)]
  if (fee.frequency === 'monthly') parts.push(t('generateInvoices.lines.billsOneMonth'))
  return parts.join(' · ')
}

const typeRank = (fee: FeeStructure) => {
  const i = TYPE_ORDER.indexOf(fee.feeType ?? 'custom')
  return i < 0 ? TYPE_ORDER.length : i
}

/** Catalog rows in fee-type order, then by name. */
export function sortForList(rows: ReadonlyArray<CatalogFee>): CatalogFee[] {
  return [...rows].sort(
    (a, b) => typeRank(a.fee) - typeRank(b.fee) || a.fee.name.localeCompare(b.fee.name),
  )
}
