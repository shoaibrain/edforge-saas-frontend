/** "adds Pre-K", "removes Saturday": how one side of a list differs from what the editor showed. */
export function listChange(
  before: readonly string[],
  after: readonly string[],
  t: (key: string, options: { items: string }) => string,
  language: string,
): string | undefined {
  const names = new Intl.ListFormat(language.startsWith('ne') ? 'ne' : 'en-US', { type: 'conjunction' })
  const added = after.filter((item) => !before.includes(item))
  const removed = before.filter((item) => !after.includes(item))
  const parts = [
    added.length > 0 && t('common:saveConflict.adds', { items: names.format(added) }),
    removed.length > 0 && t('common:saveConflict.removes', { items: names.format(removed) }),
  ].filter(Boolean)
  return parts.join('; ') || undefined
}
