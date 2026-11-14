/** i18n key for an audit action; the card falls back to the raw action. */
export function auditActionKey(action: string): string {
  return `auditTrail.actions.${action.replace(/\./g, '_')}`
}

/** The status change a row records, when its before/after carry one. */
export function auditStatusChange(entry: { before?: Record<string, unknown>; after?: Record<string, unknown> }) {
  const from = entry.before?.status
  const to = entry.after?.status
  return typeof from === 'string' && typeof to === 'string' && from !== to ? { from, to } : null
}
