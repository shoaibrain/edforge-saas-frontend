/** What a statement line is called: the bill it is for, or how a payment was made, with the paper's number. */
import type { LedgerRow } from './ledger-rows'

export function ledgerWords(row: LedgerRow, titles: ReadonlyMap<string, string> | undefined, t: (key: string, options?: Record<string, unknown>) => string) {
  const kind = t(`studentAccount.ledger.kinds.${row.kind}`)
  if (row.descriptions.length > 1) return { title: t('studentAccount.ledger.kindAcross', { kind, count: row.descriptions.length }), number: undefined }
  // The server's line says what a payment was made by and which paper it is: "Payment R-1 via Card · invoice …".
  const paid = row.kind === 'payment' ? /^Payment (\S+) via (.+?)(?: [·→]|$)/.exec(row.descriptions[0] ?? '') : null
  if (paid) return { title: t('studentAccount.ledger.paidBy', { method: paid[2] }), number: paid[1] }
  const number = row.kind === 'invoice' ? /^Invoice (\S+)/.exec(row.descriptions[0] ?? '')?.[1] : undefined
  return { title: (row.kind === 'invoice' && row.link && titles?.get(row.link.id)) || kind, number }
}
