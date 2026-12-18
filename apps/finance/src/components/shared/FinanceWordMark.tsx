import { StatusWord } from '@edforge/ui'
import type { FinanceWord } from '../../lib/finance-words'

/**
 * A Finance word on screen. In a row an ordinary state is a plain word and an
 * exception a chip; a record's header (`record`) always draws the chip, as the
 * approved invoice and receipt do.
 */
export function FinanceWordMark({ word, record = false, className }: { word: FinanceWord | null; record?: boolean; className?: string }) {
  if (!word) return null
  const chip = record || word.chip
  return <StatusWord tone={word.tone} label={word.label} form={chip ? 'chip' : 'word'} glyph={chip ? undefined : null} className={className} />
}
