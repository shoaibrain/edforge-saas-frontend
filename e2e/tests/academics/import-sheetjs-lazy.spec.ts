// The SheetJS chunk (`sheetjs`, its own entry in scripts/bundle-budget.json) is
// fetched only once someone picks a file on Import students, never with the page.

import { test, expect } from '../../fixtures/test'
import { mockAcademicsApi } from '../../fixtures/academics'

test.describe('Import students: SheetJS loads on file pick only', () => {
  test.use({ role: 'TenantAdmin' })

  test('no SheetJS request until a file is chosen @smoke', async ({ page }) => {
    await mockAcademicsApi(page)
    const sheetjs: string[] = []
    page.on('request', (req) => {
      if (/\/sheetjs(\.[^/]*)?\.js$/.test(new URL(req.url()).pathname)) sheetjs.push(req.url())
    })
    await page.goto('/academics/students/import')
    await page.getByRole('radio', { name: /^Another system/ }).click()
    const input = page.getByTestId('import-file')
    await expect(input).toBeAttached()
    await page.waitForLoadState('networkidle')
    expect(sheetjs, 'SheetJS loaded with the page').toEqual([])

    await input.setInputFiles({ name: 'students.csv', mimeType: 'text/csv', buffer: Buffer.from('First name,Last name,Grade\nAda,Lovelace,7\n') })
    await expect.poll(() => sheetjs.length, { message: 'SheetJS is fetched when a file is picked' }).toBeGreaterThan(0)
  })
})
