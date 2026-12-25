/** A field the response lists as left out is unknown to the page: never shown as empty, never saved back. */
export function isOmitted(record: object, field: string): boolean {
  return (record as { withheldFields?: string[] }).withheldFields?.includes(field) ?? false
}
