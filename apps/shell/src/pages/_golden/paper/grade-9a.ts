/**
 * Grade 9 A of the sample school (test-utils/fixtures/sample-school, from the design's data file),
 * as the approved Print ID cards view prints it: in student-ID order, three students without a
 * photo yet. The sample school has no photos, so the others print their initials in the photo box.
 */
import type { SchoolPaperBrand } from '@edforge/ui'

export interface GoldenHolder {
  name: string
  studentId: string
  photo: boolean
}

const NO_PHOTO = new Set(['2021-5592', '2024-0523', '2025-0402'])

export const GRADE_9A: GoldenHolder[] = [
  ['Lucas Hill', '2020-3325'],
  ['Violet Campbell', '2020-9440'],
  ['Nora Wright', '2021-5592'],
  ['Theo Washington', '2021-6211'],
  ['Nathan Smith', '2022-2363'],
  ['Henry Hernandez', '2022-8478'],
  ['Katherine Miller', '2023-1263'],
  ['Scarlett Powell', '2023-2817'],
  ['James Gordon', '2023-4630'],
  ['Logan Jordan', '2023-5249'],
  ['Chloe Greene', '2024-0523'],
  ['Liam Graham', '2024-1401'],
  ['June Myers', '2024-7516'],
  ['Diego Thompson', '2025-0402'],
  ['Brady Miller', '2025-0560'],
  ['Miles Torres', '2025-4287'],
  ['Isabella Russell', '2026-3705'],
  ['Felix Singh', '2026-6554'],
].map(([name, studentId]) => ({ name: name!, studentId: studentId!, photo: !NO_PHOTO.has(studentId!) }))

export const ALDER: SchoolPaperBrand = {
  name: { en: 'Alder Ridge School' },
  motto: { en: 'Learning with purpose' },
  address: { en: '240 Linden Street, Ridgeton, CO · (970) 555-0145' },
  // guardrail-allow style/colour-literal: the sample school's own brand colour, school data printed on its papers (SP-1)
  color: '#1d3a6e',
  monogram: 'AR',
  crest: 'shield',
  template: 'tall',
}

export const VALID_UNTIL = 'Valid until Jun 11, 2027'
