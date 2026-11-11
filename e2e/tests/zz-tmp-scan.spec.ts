import { test } from '../fixtures/test'
import { mockAcademicsApi } from '../fixtures/academics'
import { mockPeopleApi } from '../fixtures/people'
const DIR = '/tmp/claude-0/-home-user-edforge-saas-frontend/f0f42015-dc46-5e57-92c9-c8057e671969/scratchpad/settings'
const ROUTES = ['/settings', '/settings/account', '/settings/preferences', '/settings/security', '/settings/notifications', '/settings/workspace', '/settings/access', '/settings/security-policies', '/settings/branding', '/settings/organization', '/settings/organization/schools/new']
test.use({ viewport: { width: 375, height: 812 } })
test('scan @smoke', async ({ page }) => {
  test.setTimeout(240_000)
  await mockAcademicsApi(page); await mockPeopleApi(page)
  for (const r of ROUTES) {
    await page.goto(r); await page.waitForTimeout(2500)
    const info = await page.evaluate(() => {
      const vw = document.documentElement.clientWidth
      const els = Array.from(document.querySelectorAll('body *')) as HTMLElement[]
      const isClippedByScroller = (e: HTMLElement) => {
        let p = e.parentElement
        while (p) { const s = getComputedStyle(p); if (s.overflowX === 'auto' || s.overflowX === 'scroll' || s.overflowX === 'hidden' || s.overflowX === 'clip') return p.getBoundingClientRect().right <= vw + 1; p = p.parentElement }
        return false
      }
      const out = els.filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.right > vw + 1 && getComputedStyle(e).position !== 'fixed' && !isClippedByScroller(e) })
      // keep outermost offenders only
      const top = out.filter((e) => !out.includes(e.parentElement as HTMLElement))
      const scrollers = els.filter((e) => { const s = getComputedStyle(e); return (s.overflowX === 'auto' || s.overflowX === 'scroll') && e.scrollWidth > e.clientWidth + 2 }).map((e) => e.tagName + '.' + String(e.className).slice(0, 60) + ' sw=' + e.scrollWidth + ' cw=' + e.clientWidth)
      return { doc: document.documentElement.scrollWidth - vw, offenders: top.slice(0, 6).map((e) => e.tagName + '.' + String(e.className).slice(0, 90) + ' right=' + Math.round(e.getBoundingClientRect().right) + ' txt=' + (e.textContent || '').trim().slice(0, 30)), scrollers: scrollers.slice(0, 4) }
    })
    console.log('ROUTE ' + r + ' ' + JSON.stringify(info))
    await page.screenshot({ path: DIR + '/' + (r.replace(/\//g, '_') || 'root') + '.png' })
  }
})
