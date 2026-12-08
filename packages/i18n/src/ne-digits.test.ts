/**
 * Nepali digits (S14-03, #962): a Nepali string shows numbers in Devanagari
 * digits. Interpolated values ({{count}}) are formatted at runtime and are
 * left out. The allowlist holds what is typed or copied as is: codes, hex
 * colours, phone and ID examples, numeric input placeholders and a hash.
 * It only shrinks.
 */
import { describe, expect, it } from 'vitest'
import { NAMESPACES } from './config'
import { I18N_RESOURCES } from './resources'

const ALLOWED = new Set([
  'academics:studentProfile.demographics.ethnicityHelper',
  'academics:curriculumModule.form.courseCodePlaceholder',
  'academics:curriculumModule.form.creditsPlaceholder',
  'academics:curriculumModule.form.periodsPerWeekPlaceholder',
  'academics:curriculumModule.form.materialIsbnPlaceholder',
  'academics:classrooms.classwork.titlePlaceholder',
  'academics:classrooms.page.fields.identifierTip',
  'academics:classrooms.page.fields.identifierVague',
  'academics:gradesModule.management.assignmentPlaceholder',
  'academics:gradesModule.management.assignmentPlaceholderAlt',
  'academics:gradesModule.management.pasteScoresPlaceholder',
  'branding:form.colorsHelper',
  'payments:invoiceDetail.aside.termsHashTooltip',
  'people:wizard.placeholders.staffUniqueId',
  'settings:security.page.intro.appBody',
  'settings:schoolRooms.form.roomNumberPlaceholder',
  'settings:schoolRooms.form.floorPlaceholder',
  'settings:schoolRooms.form.capacityPlaceholder',
  'settings:parts.receipt.sampleNumber',
  'settings:schoolProfile.validation.phone',
  'settings:brandingPage.validation.hex',
  'settings:wizard.basic.governmentId.placeholder',
])

function strings(obj: unknown, prefix: string, out: [string, string][]): [string, string][] {
  if (typeof obj === 'string') out.push([prefix, obj])
  else if (obj && typeof obj === 'object') for (const [k, v] of Object.entries(obj)) strings(v, prefix ? `${prefix}.${k}` : k, out)
  return out
}

describe('Nepali digits', () => {
  it('no Nepali string shows an ASCII digit outside its placeholders, but the allowlist', () => {
    const offenders: string[] = []
    const seen = new Set<string>()
    for (const ns of NAMESPACES) {
      for (const [key, value] of strings((I18N_RESOURCES.ne as Record<string, unknown>)[ns], '', [])) {
        const id = `${ns}:${key}`
        const text = value.replace(/\{\{[^}]*\}\}/g, '').replace(/<[^>]*>/g, '')
        if (!/[0-9]/.test(text)) continue
        seen.add(id)
        if (!ALLOWED.has(id)) offenders.push(`${id}: ${value}`)
      }
    }
    expect(offenders).toEqual([])
    // A fixed string leaves the list.
    expect([...ALLOWED].filter((id) => !seen.has(id))).toEqual([])
  })
})
