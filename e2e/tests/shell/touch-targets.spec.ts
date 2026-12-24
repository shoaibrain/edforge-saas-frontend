// HQ QA P1-8 (#978): on a tablet (820 px) every control in a list page has a
// hit area of at least 44 × 44 px. HQ counted 162 smaller controls on
// /academics/students at 820. The list kit (packages/ui data-table, ListSpec,
// ListToolbar, Pager) sizes its controls for touch below 1024 px and on a
// coarse pointer, so every list inherits it; this spec counts what is left.
//
// A control's hit area is measured where it is hit, not by its box: from the
// control's centre, a point 21.5 px out on each axis must still land on the
// control (or its label). A pseudo-element that widens the target counts; a
// neighbour that covers part of it does not.

import type { Page } from '@playwright/test'
import { test, expect } from '../../fixtures/test'
import { mockAcademicsApi } from '../../fixtures/academics'
import { mockFinanceApi, paymentShapes } from '../../fixtures/finance'

const TABLET = { width: 820, height: 1180 }

/** The controls in `scope` whose hit area is under 44 px on an axis, described for the failure message. */
async function smallTargets(page: Page, scope: string): Promise<string[]> {
  return page.evaluate((scopeSelector) => {
    const SELECTOR = [
      'a[href]',
      'button',
      'input:not([type="hidden"])',
      'select',
      'textarea',
      'summary',
      '[role="button"]',
      '[role="link"]',
      '[role="checkbox"]',
      '[role="tab"]',
      '[role="combobox"]',
      '[role="switch"]',
      '[role="menuitem"]',
    ].join(',')
    const root = document.querySelector(scopeSelector) ?? document.body
    const out: string[] = []
    const seen = new Set<Element>()
    for (const el of Array.from(root.querySelectorAll<HTMLElement>(SELECTOR))) {
      // A native input inside a custom control (a visually hidden checkbox under its box) is the box's.
      const owner = (el.closest('[role="checkbox"],[role="switch"]') as HTMLElement | null) ?? el
      if (seen.has(owner)) continue
      seen.add(owner)
      const style = getComputedStyle(owner)
      if (style.visibility === 'hidden' || style.display === 'none') continue
      owner.scrollIntoView({ block: 'center', inline: 'center' })
      const r = owner.getBoundingClientRect()
      if (r.width < 1 || r.height < 1) continue
      // sr-only controls (1 × 1, clipped) are reached by their visible label.
      if (r.width <= 1 && r.height <= 1) continue
      const label = owner instanceof HTMLInputElement ? owner.labels?.[0] ?? null : null
      const hits = (x: number, y: number) => {
        const at = document.elementFromPoint(x, y)
        return !!at && (owner === at || owner.contains(at) || (!!label && (label === at || label.contains(at))))
      }
      const cx = r.left + r.width / 2
      const cy = r.top + r.height / 2
      const wide = r.width >= 44 || (hits(cx - 21.5, cy) && hits(cx + 21.5, cy))
      const tall = r.height >= 44 || (hits(cx, cy - 21.5) && hits(cx, cy + 21.5))
      if (wide && tall) continue
      const name = (owner.getAttribute('aria-label') ?? owner.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40)
      out.push(`${owner.tagName.toLowerCase()}${owner.getAttribute('role') ? `[role=${owner.getAttribute('role')}]` : ''} "${name}" ${Math.round(r.width)}×${Math.round(r.height)}`)
    }
    window.scrollTo(0, 0)
    return out
  }, scope)
}

function report(route: string, small: string[]) {
  console.log(`[touch 820] ${route}: ${small.length} under 44 px${small.length ? `\n  ${small.join('\n  ')}` : ''}`)
}

test.describe('Touch targets on a tablet (HQ QA P1-8)', () => {
  test.use({ viewport: TABLET })

  test('Students: no control in the page under 44 px', async ({ page }) => {
    // Sixty students, one list with no pager that draws the rows near the screen. The ids are UUIDs, as `?sel=` takes only those.
    const roster = Array.from({ length: 60 }, (_, i) => {
      const n = String(i + 1).padStart(3, '0')
      const id = `00000000-0000-4000-8000-000000000${n}`
      return { id, studentId: id, firstName: `Student${n}`, lastName: 'Test', fullName: `Student${n} Test`, gradeLevel: '9', currentGradeLevel: '9', status: 'active', studentNumber: n }
    })
    await mockAcademicsApi(page, { students: roster })
    await page.goto('/academics/students')
    const grid = page.getByRole('grid', { name: 'Students' })
    await expect(grid).toHaveAttribute('aria-rowcount', '61')
    await expect.poll(() => grid.locator('tbody tr[data-row-id]').count()).toBeGreaterThanOrEqual(20)
    const small = await smallTargets(page, 'main')
    report('/academics/students', small)
    expect(small).toEqual([])
  })

  test.describe('finance', () => {
    test.use({ role: 'Accountant' })

    test('Payments: no control in the page under 44 px', async ({ page }) => {
      const s = paymentShapes()
      await mockFinanceApi(page, { payments: [s.plain, s.mixed, s.family, s.previousOnly] })
      await page.goto('/finance/payments?month=all')
      await expect(page.locator('tbody tr').filter({ hasText: /RCT-/ }).first()).toBeVisible()
      const small = await smallTargets(page, 'main')
      report('/finance/payments', small)
      expect(small).toEqual([])
    })
  })
})
