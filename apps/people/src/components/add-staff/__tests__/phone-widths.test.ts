/**
 * S13-15 (#956, audit X11): at 375 px a form field or search pill fills the
 * row instead of keeping a desktop width that runs off the screen. A width is
 * set only from `sm:` up; below that the control is `w-full`.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const repo = resolve(__dirname, '../../../../../..')
const read = (f: string) => readFileSync(resolve(repo, f), 'utf8')

// Each file, and the control in it that once had a fixed width.
const CONTROLS: [file: string, marker: string, width: string][] = [
  ['apps/people/src/components/add-staff/StaffFormPage.tsx', "aria-label={t('addStaff.job.another')}", 'w-48'],
  ['apps/people/src/routes/attendance.tsx', "placeholder={t('attendance.search')}", 'w-72'],
  ['apps/finance/src/components/billing/bill/FeeList.tsx', "placeholder={k('find')}", 'w-56'],
  ['apps/finance/src/routes/configuration/fee-structures.tsx', "placeholder={k('toolbar.search')}", 'w-72'],
  ['apps/finance/src/routes/billing/agreements/index.tsx', "placeholder={k('toolbar.search')}", 'w-80'],
  ['apps/academics/src/components/school/attendance/MonthlyReport.tsx', "placeholder={t('school.report.search')}", 'w-56'],
  ['apps/academics/src/components/school/students/EnrollmentsTab.tsx', "placeholder={t('school.students.enrollments.searchPlaceholder')}", 'w-72'],
]

/** The JSX element that holds `marker`: from its `<` to the end of the line its first `/>` is on. */
function elementAround(src: string, marker: string): string {
  const at = src.indexOf(marker)
  expect(at, marker).toBeGreaterThan(-1)
  return src.slice(src.lastIndexOf('<', at), src.indexOf('\n', src.indexOf('/>', at)))
}

describe('phone form widths (S13-15)', () => {
  it.each(CONTROLS)('%s fills the row on a phone and keeps its width from sm', (file, marker, width) => {
    const el = elementAround(read(file), marker)
    const classes = [...el.matchAll(/className="([^"]*)"/g)].flatMap((m) => m[1]!.split(/\s+/))
    expect(classes).toContain('w-full')
    expect(classes).toContain(`sm:${width}`)
    expect(classes).not.toContain(width)
  })

  it('the fee preview lays its 12 months in two rows of six on a phone', () => {
    const src = read('apps/finance/src/components/configuration/fee-form/FeeFormPage.tsx')
    expect(src).toContain('grid grid-cols-6 gap-0.5 sm:grid-cols-12')
    expect(src).not.toMatch(/className="grid grid-cols-12 gap-0\.5"/)
  })
})
