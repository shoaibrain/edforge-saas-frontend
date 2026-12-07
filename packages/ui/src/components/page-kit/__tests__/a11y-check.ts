/**
 * A rule check for the page-kit tests. expectAccessible runs axe-core first
 * (see src/__tests__/axe.ts); these hand rules stay because they also cover the rules a kit part can break on its
 * own: every control and picture has a name, no control inside a control, ids
 * are unique and every id reference resolves, lists hold list items, toggle
 * states sit on buttons, nothing focusable hides from screen readers, no
 * positive tabindex, no empty heading. Colour contrast is not checked here
 * (jsdom has no layout); the theme's contrast tests cover the tokens.
 */
import { expect } from 'vitest'
import { computeAccessibleName } from 'dom-accessibility-api'
import { axeViolations } from '../../../__tests__/axe'

const INTERACTIVE = 'a[href], button, input:not([type="hidden"]), select, textarea, [role="button"], [role="link"], [role="checkbox"], [role="menuitem"], [role="tab"], [role="option"], [role="switch"]'
const NAMED = `${INTERACTIVE}, img, [role="img"], [role="meter"], [role="progressbar"]`
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

function describe(el: Element): string {
  const html = el.outerHTML
  return html.length > 160 ? `${html.slice(0, 157)}...` : html
}

export function a11yViolations(root: Element): string[] {
  const out: string[] = []
  const doc = root.ownerDocument

  for (const el of root.querySelectorAll(NAMED)) {
    if (el.closest('[aria-hidden="true"]')) continue
    if (!computeAccessibleName(el).trim()) out.push(`no accessible name: ${describe(el)}`)
  }

  for (const el of root.querySelectorAll(INTERACTIVE)) {
    const parent = el.parentElement?.closest(INTERACTIVE)
    if (parent && root.contains(parent)) out.push(`control inside a control: ${describe(el)}`)
  }

  for (const svg of root.querySelectorAll('svg')) {
    if (svg.getAttribute('role') === 'img') continue
    if (!svg.closest('[aria-hidden="true"]')) out.push(`svg neither hidden nor named: ${describe(svg)}`)
  }

  const ids = new Map<string, number>()
  for (const el of root.querySelectorAll('[id]')) ids.set(el.id, (ids.get(el.id) ?? 0) + 1)
  for (const [id, n] of ids) if (n > 1) out.push(`duplicate id "${id}"`)

  for (const attr of ['aria-labelledby', 'aria-describedby', 'aria-controls']) {
    for (const el of root.querySelectorAll(`[${attr}]`)) {
      for (const ref of (el.getAttribute(attr) ?? '').split(/\s+/).filter(Boolean)) {
        if (!doc.getElementById(ref)) out.push(`${attr} points at missing id "${ref}": ${describe(el)}`)
      }
    }
  }

  for (const list of root.querySelectorAll('ul, ol')) {
    for (const child of list.children) {
      if (!['LI', 'SCRIPT', 'TEMPLATE'].includes(child.tagName)) out.push(`list child is not <li>: ${describe(child)}`)
    }
  }

  for (const el of root.querySelectorAll('[aria-pressed]')) {
    if (el.tagName !== 'BUTTON' && el.getAttribute('role') !== 'button') out.push(`aria-pressed off a button: ${describe(el)}`)
  }

  for (const hidden of root.querySelectorAll('[aria-hidden="true"]')) {
    if (hidden.matches(FOCUSABLE) || hidden.querySelector(FOCUSABLE)) out.push(`focusable inside aria-hidden: ${describe(hidden)}`)
  }

  for (const el of root.querySelectorAll('[tabindex]')) {
    if (Number(el.getAttribute('tabindex')) > 0) out.push(`positive tabindex: ${describe(el)}`)
  }

  for (const h of root.querySelectorAll('h1, h2, h3, h4, h5, h6, [role="heading"]')) {
    if (!(h.textContent ?? '').trim()) out.push(`empty heading: ${describe(h)}`)
  }

  return out
}

export async function expectAccessible(root: Element) {
  expect(await axeViolations(root)).toEqual([])
  expect(a11yViolations(root)).toEqual([])
}
