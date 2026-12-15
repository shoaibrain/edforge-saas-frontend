import { api, expect, open, personaSchoolId, test, watchErrors } from './live'

const followUpReasonCodes = new Set([
  'DAYS_LATE',
  'NEVER_PAID',
  'NO_RECENT_PAYMENT',
  'PREVIOUS_DUES',
  'HIGH_BALANCE',
  'ON_AGREEMENT',
  'PROMISE_BROKEN',
  'PROMISE_PENDING',
  'REMINDED_RECENTLY',
])

test.describe('@wave-r3 Student accounts', () => {
  test.use({ persona: 'accountant' })

  test('Student accounts - accountant - search filters and summary chips are visible', async ({ page }) => {
    const errors = watchErrors(page)
    await open(page, '/finance/accounts')
    const main = page.locator('main').first()

    await expect(main.getByRole('heading', { name: 'Student accounts', exact: true }).first()).toBeVisible({ timeout: 20_000 })
    await expect(main.getByPlaceholder('Search a child', { exact: true })).toBeVisible({ timeout: 20_000 })
    await expect(main.getByRole('button', { name: 'Status: Enrolled', exact: true })).toBeVisible({ timeout: 20_000 })
    await expect(main.getByRole('button', { name: 'Grade: Any grade', exact: true })).toBeVisible({ timeout: 20_000 })

    for (const name of [/^Owes/, /^Late/, /^All/]) {
      await expect(main.getByRole('button', { name }).first()).toBeVisible({ timeout: 20_000 })
    }

    expect(errors).toEqual([])
  })

  test('Student accounts - accountant - All chip agrees with the API total', async ({ page, request }) => {
    const errors = watchErrors(page)
    const schoolId = await personaSchoolId(request, 'accountant')
    await open(page, '/finance/accounts')

    const allChip = page.locator('main').getByRole('button', { name: /^All/ }).first()
    await expect(allChip).toBeVisible({ timeout: 20_000 })
    const label = (await allChip.getAttribute('aria-label')) ?? (await allChip.innerText())
    const match = label.match(/All\s*([\d,]+)/i)
    if (!match) throw new Error(`Could not read the total from the All chip: ${label}`)
    const uiTotal = Number(match[1].replace(/,/g, ''))

    const response = await api(request, 'accountant', 'GET', `/finance/schools/${schoolId}/student-accounts?limit=1`)
    expect(response.status).toBe(200)
    const rawTotal = response.json?.total ?? response.json?.count
    test.fixme(rawTotal === undefined || rawTotal === null, 'student-accounts API response does not expose a total')

    const apiTotal = Number(rawTotal)
    expect(Number.isFinite(apiTotal)).toBe(true)
    expect(uiTotal).toBe(apiTotal)
    expect(errors).toEqual([])
  })
})

test.describe('@wave-r3 Follow-up ranking', () => {
  test.use({ persona: 'accountant' })

  test('Follow-up ranking - accountant - ranked accounts have stable scores and allowed reasons', async ({ request }) => {
    const schoolId = await personaSchoolId(request, 'accountant')
    const route = `/finance/schools/${schoolId}/student-accounts?sort=followUp&limit=50`
    const readItems = (payload: any): any[] => {
      const value = Array.isArray(payload) ? payload : payload?.items
      expect(Array.isArray(value)).toBe(true)
      return value as any[]
    }
    const idOf = (item: any) => item.id ?? item.accountId ?? item.studentAccountId

    const first = await api(request, 'accountant', 'GET', route)
    expect(first.status).toBe(200)
    const items = readItems(first.json)

    items.forEach((item, index) => {
      expect(idOf(item), `ranked account ${index} has an id`).toBeTruthy()
      expect(item.followUp, `ranked account ${index} has follow-up data`).toBeTruthy()
      expect(typeof item.followUp.priority).toBe('string')
      expect(typeof item.followUp.score).toBe('number')
      expect(Number.isFinite(item.followUp.score)).toBe(true)
      expect(Array.isArray(item.followUp.reasons)).toBe(true)

      for (const reason of item.followUp.reasons) {
        expect(typeof reason.code).toBe('string')
        expect(followUpReasonCodes.has(reason.code)).toBe(true)
      }

      if (index > 0) {
        expect(item.followUp.score).toBeLessThanOrEqual(items[index - 1].followUp.score)
      }
    })

    let highPriorityAppearsLater = false
    for (let index = items.length - 1; index >= 0; index--) {
      const priority = items[index].followUp.priority
      if (priority === 'high') highPriorityAppearsLater = true
      if (priority === 'none') expect(highPriorityAppearsLater).toBe(false)
    }

    const second = await api(request, 'accountant', 'GET', route)
    expect(second.status).toBe(200)
    expect(readItems(second.json).map(idOf)).toEqual(items.map(idOf))
  })

  test('Follow-up ranking - accountant - bogus sort is rejected with 400', async ({ request }) => {
    const schoolId = await personaSchoolId(request, 'accountant')
    const response = await api(
      request,
      'accountant',
      'GET',
      `/finance/schools/${schoolId}/student-accounts?sort=bogus&limit=50`,
    )
    expect(response.status).toBe(400)
  })

  for (const persona of ['teacher', 'parent'] as const) {
    test(`Follow-up ranking - ${persona} - ranked accounts are refused with 403`, async ({ request }) => {
      const schoolId = await personaSchoolId(request, 'accountant')
      const response = await api(
        request,
        persona,
        'GET',
        `/finance/schools/${schoolId}/student-accounts?sort=followUp&limit=50`,
      )
      expect(response.status).toBe(403)
    })
  }

  test('Follow-up ranking - principal - ranked accounts are readable', async ({ request }) => {
    const schoolId = await personaSchoolId(request, 'principal')
    const response = await api(
      request,
      'principal',
      'GET',
      `/finance/schools/${schoolId}/student-accounts?sort=followUp&limit=50`,
    )
    expect(response.status).toBe(200)
  })
})

test.describe('@wave-r3 Invoices', () => {
  test.use({ persona: 'accountant' })

  test('Invoices - accountant - tabs chips search and billing actions are visible', async ({ page }) => {
    const errors = watchErrors(page)
    await open(page, '/finance/invoices')
    const main = page.locator('main').first()

    await expect(main.getByRole('heading', { name: 'Invoices', exact: true }).first()).toBeVisible({ timeout: 20_000 })

    const invoicesTab = main
      .getByRole('tab', { name: 'Invoices', exact: true })
      .or(main.getByRole('button', { name: 'Invoices', exact: true }))
      .first()
    const byStudentTab = main
      .getByRole('tab', { name: 'By student', exact: true })
      .or(main.getByRole('button', { name: 'By student', exact: true }))
      .first()
    await expect(invoicesTab).toBeVisible({ timeout: 20_000 })
    await expect(byStudentTab).toBeVisible({ timeout: 20_000 })

    for (const name of [/^All/, /^Drafts/, /^Open/, /^Paid/, /^Written off/, /^Late/]) {
      await expect(main.getByRole('button', { name }).first()).toBeVisible({ timeout: 20_000 })
    }

    await expect(main.getByPlaceholder('Invoice, student or period', { exact: true })).toBeVisible({ timeout: 20_000 })
    await expect(main.getByRole('button', { name: 'Take a payment', exact: true })).toBeVisible({ timeout: 20_000 })
    await expect(main.getByRole('button', { name: 'Bill students', exact: true })).toBeVisible({ timeout: 20_000 })
    expect(errors).toEqual([])
  })

  test('Invoices - accountant - Paid filter leaves the list free of page errors', async ({ page }) => {
    const errors = watchErrors(page)
    await open(page, '/finance/invoices')
    const main = page.locator('main').first()
    const invoicesTab = main
      .getByRole('tab', { name: 'Invoices', exact: true })
      .or(main.getByRole('button', { name: 'Invoices', exact: true }))
      .first()
    const paidChip = main.getByRole('button', { name: /^Paid/ }).first()

    await expect(invoicesTab).toBeVisible({ timeout: 20_000 })
    await invoicesTab.click()
    await expect(paidChip).toBeVisible({ timeout: 20_000 })
    await paidChip.click()
    await page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => undefined)
    await expect(page.locator('.animate-pulse:visible')).toHaveCount(0, { timeout: 20_000 })
    await expect(main).toBeVisible({ timeout: 20_000 })
    expect(errors).toEqual([])
  })
})

test.describe('@wave-r3 Fee structures', () => {
  test.use({ persona: 'accountant' })

  test('Fee structures - accountant - grade prices and Price sheet grid render', async ({ page }) => {
    const errors = watchErrors(page)
    await open(page, '/finance/configuration/fee-structures')
    const main = page.locator('main').first()

    await expect(main.getByRole('heading', { name: 'Fee structures', exact: true }).first()).toBeVisible({ timeout: 20_000 })
    await expect(main.getByRole('button', { name: 'New fee', exact: true })).toBeVisible({ timeout: 20_000 })

    const byFeeTab = main
      .getByRole('tab', { name: 'By fee', exact: true })
      .or(main.getByRole('button', { name: 'By fee', exact: true }))
      .first()
    const priceSheetTab = main
      .getByRole('tab', { name: 'Price sheet', exact: true })
      .or(main.getByRole('button', { name: 'Price sheet', exact: true }))
      .first()
    await expect(byFeeTab).toBeVisible({ timeout: 20_000 })
    await expect(priceSheetTab).toBeVisible({ timeout: 20_000 })

    const gradeRows = main
      .getByRole('row')
      .filter({ hasText: /Grade\s*\d+/i })
      .filter({ hasText: /NPR/ })
    if ((await gradeRows.count()) > 0) {
      await expect(gradeRows.first()).toBeVisible({ timeout: 20_000 })
    } else {
      await expect(main.getByText(/Grade\s*\d+/i).first()).toBeVisible({ timeout: 20_000 })
      await expect(main.getByText(/NPR/).first()).toBeVisible({ timeout: 20_000 })
    }

    await priceSheetTab.click()
    const priceSheet = main.getByRole('table').or(main.getByRole('grid')).first()
    await expect(priceSheet).toBeVisible({ timeout: 20_000 })
    await page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => undefined)
    expect(errors).toEqual([])
  })
})

test.describe('@wave-r3 Take a payment', () => {
  test.use({ persona: 'accountant' })

  test('Take a payment - accountant - two-letter search shows a selectable payer', async ({ page }) => {
    const errors = watchErrors(page)
    await open(page, '/finance/payments/record')
    const main = page.locator('main').first()

    await expect(main.getByRole('heading', { name: 'Take a payment', exact: true }).first()).toBeVisible({ timeout: 20_000 })
    await expect(main.getByText('Who is paying?', { exact: true }).first()).toBeVisible({ timeout: 20_000 })
    const search = main.getByPlaceholder('Search a student or a family', { exact: true })
    await expect(search).toBeVisible({ timeout: 20_000 })
    await search.fill('Aa')

    const results = page.getByRole('option').or(page.getByRole('button').filter({ hasText: /Aa/i }))
    await expect(results.first()).toBeVisible({ timeout: 20_000 })
    expect(errors).toEqual([])
  })

  test('Take a payment - accountant - empty form cannot submit and Cancel returns to payments', async ({ page }) => {
    const errors = watchErrors(page)
    await open(page, '/finance/payments/record')
    const main = page.locator('main').first()
    const finalSubmit = main.getByRole('button', { name: /^(Record|Record payment|Take payment)$/i })

    const submitCount = await finalSubmit.count()
    for (let index = 0; index < submitCount; index++) {
      await expect(finalSubmit.nth(index)).toBeDisabled()
    }

    await main.getByRole('button', { name: 'Cancel', exact: true }).click()
    await expect(page).toHaveURL(/\/finance\/payments(?:\/)?(?:\?.*)?$/, { timeout: 20_000 })
    await expect(page.getByRole('heading', { name: 'Payments', exact: true }).first()).toBeVisible({ timeout: 20_000 })
    expect(errors).toEqual([])
  })
})

test.describe('@wave-r3 Payments list honesty', () => {
  test.use({ persona: 'accountant' })

  test('Payments list honesty - accountant - API amounts and dates are valid and the UI opens', async ({ page, request }) => {
    const schoolId = await personaSchoolId(request, 'accountant')
    const response = await api(request, 'accountant', 'GET', `/finance/schools/${schoolId}/payments?limit=5`)
    expect(response.status).toBe(200)

    const payload = response.json?.items ?? response.json?.payments
    expect(Array.isArray(payload)).toBe(true)
    const items = payload as any[]
    for (const item of items) {
      expect(typeof item.amount).toBe('number')
      expect(Number.isFinite(item.amount)).toBe(true)
      expect(item.amount).toBeGreaterThanOrEqual(0)

      const recordedDate = item.paidAt
      expect(['string', 'number']).toContain(typeof recordedDate)
      expect(String(recordedDate).trim().length).toBeGreaterThan(0)
    }

    const errors = watchErrors(page)
    await open(page, '/finance/payments')
    await expect(page.getByRole('heading', { name: 'Payments', exact: true }).first()).toBeVisible({ timeout: 20_000 })
    expect(errors).toEqual([])
  })
})

test.describe('@wave-r3 Discounts and scholarships', () => {
  test.use({ persona: 'accountant' })

  test('Discounts and scholarships - accountant - New rule opens a form with a student picker', async ({ page }) => {
    const errors = watchErrors(page)
    await open(page, '/finance/configuration/discount-rules')

    await expect(page.getByRole('heading', { name: 'Discount rules', exact: true }).first()).toBeVisible({ timeout: 20_000 })
    await page.getByRole('button', { name: 'New rule', exact: true }).click()
    await expect(page).toHaveURL(/\/finance\/configuration\/discount-rules\/new(?:\/)?(?:\?.*)?$/, { timeout: 20_000 })

    const main = page.locator('main').first()
    await expect(main.getByRole('heading').first()).toBeVisible({ timeout: 20_000 })
    await expect(main.locator('input').first()).toBeVisible({ timeout: 20_000 })
    await page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => undefined)
    expect(errors).toEqual([])
  })

  test('Discounts and scholarships - accountant - discount rules API returns a list', async ({ request }) => {
    const schoolId = await personaSchoolId(request, 'accountant')
    const response = await api(request, 'accountant', 'GET', `/finance/schools/${schoolId}/discount-rules`)
    expect(response.status).toBe(200)
    const rules = Array.isArray(response.json) ? response.json : response.json?.items
    expect(Array.isArray(rules)).toBe(true)
  })

  test('Discounts and scholarships - teacher - empty rule creation is refused with 403', async ({ request }) => {
    const schoolId = await personaSchoolId(request, 'accountant')
    const response = await api(request, 'teacher', 'POST', `/finance/schools/${schoolId}/discount-rules`, {})
    expect(response.status).toBe(403)
  })
})

test.describe('@wave-r3 Role split', () => {
  test.use({ persona: 'accountant' })

  for (const persona of ['teacher', 'student', 'parent'] as const) {
    test(`Role split - ${persona} - payments API is refused with 403`, async ({ request }) => {
      const schoolId = await personaSchoolId(request, 'accountant')
      const response = await api(request, persona, 'GET', `/finance/schools/${schoolId}/payments?limit=1`)
      expect(response.status).toBe(403)
    })
  }
})

test.describe('@wave-r4 Collection notes', () => {
  test.use({ persona: 'accountant' })

  test('Collection notes - accountant - finance API saves a note and promise date then ranks PROMISE_PENDING', async () => {
    test.fixme(true, 'backend slice R4 (PR 1903) not deployed')
    // TODO: #1903
  })

  test('Collection notes - teacher - collection note creation is refused with 403', async () => {
    test.fixme(true, 'backend slice R4 (PR 1903) not deployed')
    // TODO: #1903
  })
})
