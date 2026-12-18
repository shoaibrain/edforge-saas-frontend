/**
 * Who answered a family form (gap 4, forms/responses): the sentence, each
 * question summed up, the Answered / Not yet filter and one family's answers
 * with the typed signature.
 */
import { test, expect } from '../../fixtures/test'
import { E2E_TENANT } from '../../fixtures/role-data.mjs'

const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) })

const form = {
  formId: 'frm-1',
  schoolId: E2E_TENANT.schoolId,
  title: 'Trip to Chandragiri, Grade 7',
  dueDate: '2026-12-27',
  questions: [
    { id: 'q1', type: 'yes_no', label: 'May your child join the trip?', required: true },
    { id: 'q2', type: 'text', label: 'Anything the teachers should know', required: false },
  ],
  requiresSignature: true,
  status: 'published',
  createdBy: 'u',
  createdAt: '2026-12-15T05:00:00.000Z',
  updatedAt: '2026-12-15T05:00:00.000Z',
  version: 2,
}
const answer = (studentId: string, yes: boolean, text?: string) => ({
  formId: 'frm-1',
  studentId,
  answers: { q1: yes, ...(text ? { q2: text } : {}) },
  signature: { name: 'Sarita Sharma', signedAt: '2026-12-15T13:42:00.000Z', signedBy: 'u' },
  submittedBy: 'u',
  submittedAt: '2026-12-15T13:42:00.000Z',
  version: 1,
})
const student = (id: string, first: string) => ({ studentId: id, firstName: first, lastName: 'Sharma', currentGradeLevel: '7', classSection: 'A', schoolId: E2E_TENANT.schoolId })

test.describe('who answered a family form', () => {
  test.use({ role: 'Principal' })

  test('reads the answers as a sentence and opens one family', async ({ page }, testInfo) => {
    await page.clock.setFixedTime(new Date('2026-12-16T03:00:00Z'))
    await page.route('**/api/tenants/my/settings**', (r) => r.fulfill(json({ regional: { defaultCurrency: 'NPR', defaultTimezone: 'Asia/Kathmandu', defaultCalendarSystem: 'gregorian', defaultLocale: 'en-US', defaultNumberFormat: 'international', defaultWeekStartsOn: 'monday' }, featureSwitches: { acadGuardianForms: true } })))
    await page.route('**/api/academics/forms/frm-1?**', (r) => r.fulfill(json(form)))
    await page.route('**/api/academics/forms/frm-1/responses?**', (r) => {
      const state = new URL(r.request().url()).searchParams.get('state')
      return r.fulfill(json(state === 'missing' ? { state, missingStudentIds: ['s3'], missingTotal: 1 } : { state, items: [answer('s1', true, 'Gets travel sick.'), answer('s2', false)] }))
    })
    await page.route('**/api/academics/students/s*?**', (r) => {
      const id = r.request().url().match(/students\/(s\d)/)![1]
      return r.fulfill(json(student(id, { s1: 'Aarav', s2: 'Anvi', s3: 'Binod' }[id]!)))
    })
    await page.goto('/academics/forms/frm-1/responses')
    await expect(page.getByText('1 of 3 families said yes · 1 said no · 1 haven’t answered')).toBeVisible()
    await expect(page.getByText(/“Gets travel sick\.”/).first()).toBeVisible()
    await page.screenshot({ path: testInfo.outputPath('responses.png'), fullPage: true })
    await page.getByRole('radio', { name: /Not yet/ }).click()
    await expect(page.getByText('Binod Sharma').first()).toBeVisible()
    await page.getByRole('radio', { name: /Everyone/ }).click()
    await page.getByRole('button', { name: /Aarav Sharma/ }).click()
    await expect(page.getByRole('dialog').getByText('Sarita Sharma')).toBeVisible()
  })
})
