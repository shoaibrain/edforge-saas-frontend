import type { FeeStructure } from '@edforge/types'
import type { CatalogFee } from './catalog'
import type { PickerGroup, PickerOption } from './FeePicker'
import { AD_HOC_FEE_TYPES } from './types'

type Translate = (key: string, options?: Record<string, unknown>) => string

const TYPE_ORDER = [...AD_HOC_FEE_TYPES, 'custom'] as const

export const typeLabel = (fee: FeeStructure, t: Translate) =>
  t(`feeStructure.types.${fee.feeType ?? 'custom'}`, { defaultValue: fee.feeType ?? '' })

export const frequencyLabel = (fee: FeeStructure, t: Translate) =>
  t(`feeStructure.frequencies.${fee.frequency}`, { defaultValue: fee.frequency })

/** "Transport · Monthly · bills one month". */
export function lineMeta(fee: FeeStructure, t: Translate): string {
  const parts = [typeLabel(fee, t), frequencyLabel(fee, t)]
  if (fee.frequency === 'monthly') parts.push(t('generateInvoices.lines.billsOneMonth'))
  return parts.join(' · ')
}

/** Picker groups in fee-type order. */
export function pickerGroups(
  rows: ReadonlyArray<{ row: CatalogFee; disabledReason?: PickerOption['disabledReason']; meta?: string }>,
  t: Translate,
): PickerGroup[] {
  return TYPE_ORDER.map((type) => ({
    label: t(`feeStructure.types.${type}`, { defaultValue: type }),
    options: rows
      .filter(({ row }) => (row.fee.feeType ?? 'custom') === type)
      .map(({ row, disabledReason, meta }) => ({
        key: row.key,
        label: row.fee.name,
        meta: meta ?? frequencyLabel(row.fee, t),
        amount: Number(row.fee.amount) || 0,
        disabledReason,
      })),
  })).filter((g) => g.options.length > 0)
}
