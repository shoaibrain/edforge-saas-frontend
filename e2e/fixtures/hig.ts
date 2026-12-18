// Apple HIG checks every wave's @phone spec calls (#717 spec §3.0, §4).
// Run them at 360×740, 390×844 and 727×400, and once with the app in Nepali.

import type { Locator, Page } from '@playwright/test'
import { expect } from '@playwright/test'

function rootOf(scope: Page | Locator): Locator {
  return 'evaluateAll' in scope ? scope : scope.locator('body')
}

/** P4: neither the page nor the shell's content pane scrolls sideways. */
export async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => {
    const doc = document.scrollingElement
    const main = document.getElementById('main-content')
    return {
      page: doc ? doc.scrollWidth - doc.clientWidth : 0,
      main: main ? main.scrollWidth - main.clientWidth : 0,
    }
  })
  expect(overflow.page, 'the page scrolls sideways').toBeLessThanOrEqual(0)
  expect(overflow.main, '#main-content scrolls sideways').toBeLessThanOrEqual(0)
}

const INTERACTIVE = 'a[href], button, input:not([type="hidden"]), select, textarea, [role="button"], [role="radio"], [role="checkbox"], [role="tab"], [role="switch"]'

/**
 * Rule 7: every visible control in `scope` is at least `min`×`min` CSS px.
 * A link inside running text opts out with `data-hig-inline`.
 */
export async function expectTapTargets(scope: Page | Locator, min = 44): Promise<void> {
  const root = rootOf(scope)
  const offenders = await root.locator(INTERACTIVE).evaluateAll((els, minPx) => {
    return els
      .filter((el) => {
        const r = el.getBoundingClientRect()
        const style = getComputedStyle(el)
        if (r.width === 0 || r.height === 0 || style.visibility === 'hidden') return false
        if (el.closest('[data-hig-inline]')) return false
        if (el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio')) {
          const label = el.closest('label')
          if (label) {
            const lr = label.getBoundingClientRect()
            return lr.width < minPx || lr.height < minPx
          }
        }
        // A switch draws its 44px hit area as a ::before around the track (#717 F0b); the glass back pill as an ::after.
        let hitW = r.width
        let hitH = r.height
        for (const pseudo of ['::before', '::after']) {
          const p = getComputedStyle(el, pseudo)
          if (p.content === 'none' || p.position !== 'absolute') continue
          hitW = Math.max(hitW, parseFloat(p.width) || 0, parseFloat(p.minWidth) || 0)
          hitH = Math.max(hitH, parseFloat(p.height) || 0)
        }
        return Math.round(hitW) < minPx || Math.round(hitH) < minPx
      })
      .map((el) => {
        const r = el.getBoundingClientRect()
        const name = el.getAttribute('aria-label') ?? el.textContent?.trim().slice(0, 40) ?? el.tagName
        return `${el.tagName.toLowerCase()} "${name}" ${Math.round(r.width)}×${Math.round(r.height)}`
      })
  }, min)
  expect(offenders, `controls under ${min}px`).toEqual([])
}

/** Rule 7: fields are at least 16px, so iOS does not zoom on focus. */
export async function expectFieldFontSize(scope: Page | Locator, min = 16): Promise<void> {
  const root = rootOf(scope)
  const small = await root.locator('input:not([type="checkbox"]):not([type="radio"]):not([type="hidden"]), select, textarea').evaluateAll(
    (els, minPx) =>
      els
        .filter((el) => el.getBoundingClientRect().width > 0 && parseFloat(getComputedStyle(el).fontSize) < minPx)
        .map((el) => `${el.tagName.toLowerCase()} ${el.getAttribute('aria-label') ?? el.getAttribute('name') ?? ''} ${getComputedStyle(el).fontSize}`),
    min,
  )
  expect(small, `fields under ${min}px`).toEqual([])
}

/**
 * P1: no tables or grids on a phone screen; lists are MobileCardList rows. A
 * chart's figures as a screen-reader table (`ChartFigure`, `sr-only`) are not
 * on the screen.
 */
export async function expectNoTable(scope: Page | Locator): Promise<void> {
  const root = rootOf(scope)
  await expect(root.locator(':is(table, [role="table"], [role="grid"]):visible:not(.sr-only)')).toHaveCount(0)
}
