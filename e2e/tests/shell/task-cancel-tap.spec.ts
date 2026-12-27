// Cancel is drawn 36px high; on a phone it takes taps over 44px.
import { test, expect } from '../../fixtures/test'
import { mockAcademicsApi } from '../../fixtures/academics'

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

test('a tap just outside Cancel still reaches it', async ({ page }) => {
  await mockAcademicsApi(page)
  await page.goto('/academics/classrooms/create')
  const cancel = page.locator('[data-task-cancel]')
  await expect(cancel).toBeVisible()
  await expect(page.locator('#ef-boot')).toHaveCount(0)
  const box = (await cancel.boundingBox())!
  for (const y of [box.y - 3, box.y + box.height + 3]) {
    expect(await page.evaluate(([px, py]) => !!document.elementFromPoint(px!, py!)?.closest('[data-task-cancel]'), [box.x + box.width / 2, y])).toBe(true)
  }
})
