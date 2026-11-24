const FOCUSABLE = 'input:not([type="hidden"]), select, textarea, button, [tabindex]:not([tabindex="-1"]), [contenteditable="true"]'

/** Focus a field by id; a group id focuses its first control. */
export function focusFieldById(fieldId: string): boolean {
  const el = document.getElementById(fieldId)
  if (!el) return false
  const target = el.matches(FOCUSABLE) ? el : el.querySelector<HTMLElement>(FOCUSABLE) ?? el
  target.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
  target.focus({ preventScroll: true })
  return true
}
