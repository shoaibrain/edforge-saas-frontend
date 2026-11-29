import { describe, it, expect } from 'vitest'
import { ACADEMIC_SUBJECT_DESCRIPTORS } from '@aibrains/shared-types'
import { i18n, initI18n } from '@edforge/i18n'
import {
  ACADEMIC_SUBJECT_OPTIONS,
  courseFormSchema,
  deriveSubjectAreaFromAcademicSubject,
  getAcademicSubjectLabel,
  sortGradeCodes,
} from './course.form'

describe('sortGradeCodes', () => {
  it('sorts into canonical catalog order (PG → … → 10)', () => {
    expect(sortGradeCodes(['1', 'PG', 'LKG', 'NUR'])).toEqual(['PG', 'NUR', 'LKG', '1'])
  })

  it('sorts numeric grades numerically, not lexically', () => {
    expect(sortGradeCodes(['10', '2', '9'])).toEqual(['2', '9', '10'])
  })

  it('dedupes and drops nothing for known codes', () => {
    expect(sortGradeCodes(['7', '6', '7'])).toEqual(['6', '7'])
  })
})

describe('courseFormSchema', () => {
  const valid = {
    courseCode: 'NCF-OCS-G68',
    courseName: 'Computer Science',
    academicSubject: 'optional_computer_science',
    courseType: 'elective',
    credits: 1,
    typicalDuration: 'year',
    gradeLevels: ['6', '7', '8'],
  }

  it('keeps materials, so they reach the save payload', () => {
    const parsed = courseFormSchema.parse({
      ...valid,
      textbooks: [{ type: 'textbook', title: 'Computer Basics', author: '', isbn: '', isRequired: true }],
    })
    expect(parsed.textbooks).toHaveLength(1)
  })

  it('refuses a material without a title', () => {
    expect(() => courseFormSchema.parse({ ...valid, textbooks: [{ type: 'workbook', title: '' }] })).toThrow()
  })

  it('takes a curriculum and a CDC/NEB code', () => {
    const parsed = courseFormSchema.parse({ ...valid, curriculumRef: 'CDC_NCF_2076', stateSubjectCode: '004' })
    expect(parsed.curriculumRef).toBe('CDC_NCF_2076')
    expect(parsed.stateSubjectCode).toBe('004')
  })

  it('no longer carries prerequisites (left off the form)', () => {
    const parsed = courseFormSchema.parse({ ...valid, prerequisites: ['x'] })
    expect('prerequisites' in parsed).toBe(false)
  })

  it('refuses a code with a space and credits above 12', () => {
    expect(() => courseFormSchema.parse({ ...valid, courseCode: 'MATH 08476' })).toThrow()
    expect(() => courseFormSchema.parse({ ...valid, credits: 15 })).toThrow()
  })
})

const PILOT_ACADEMIC_SUBJECTS = ['general_knowledge', 'moral_education', 'computer_science', 'early_literacy', 'our_surroundings'] as const

describe('pilot academic subjects', () => {
  it('come from the shared-types enum', () => {
    for (const v of PILOT_ACADEMIC_SUBJECTS) expect(ACADEMIC_SUBJECT_DESCRIPTORS).toContain(v)
  })

  it('offers each once in the subject select', () => {
    const values = ACADEMIC_SUBJECT_OPTIONS.map((o) => o.value)
    for (const v of PILOT_ACADEMIC_SUBJECTS) expect(values.filter((x) => x === v)).toHaveLength(1)
    expect(values).toContain('mathematics')
  })

  it('validates them on the course form', () => {
    for (const academicSubject of PILOT_ACADEMIC_SUBJECTS) {
      expect(
        courseFormSchema.safeParse({
          courseCode: 'X-1',
          courseName: 'Pilot subject',
          academicSubject,
          courseType: 'required',
          credits: 1,
          typicalDuration: 'year',
          gradeLevels: ['2'],
        }).success,
      ).toBe(true)
    }
  })

  it('derives a subject area for each', () => {
    expect(deriveSubjectAreaFromAcademicSubject('computer_science')).toBe('technology')
    expect(deriveSubjectAreaFromAcademicSubject('our_surroundings')).toBe('social_studies')
    expect(deriveSubjectAreaFromAcademicSubject('early_literacy')).toBe('english_language_arts')
    expect(deriveSubjectAreaFromAcademicSubject('general_knowledge')).toBe('other')
  })

  it('labels them in the current language', async () => {
    initI18n()
    await i18n.changeLanguage('en')
    expect(getAcademicSubjectLabel('early_literacy')).toBe('Rhymes & Reading')
    expect(getAcademicSubjectLabel('our_surroundings')).toBe('Our Surroundings (Hamro Serofero)')
    await i18n.changeLanguage('ne')
    expect(getAcademicSubjectLabel('moral_education')).toBe('नैतिक शिक्षा')
    expect(getAcademicSubjectLabel('our_surroundings')).toBe('हाम्रो सेरोफेरो')
    expect(getAcademicSubjectLabel('mathematics')).toBe('Mathematics')
    await i18n.changeLanguage('en')
  })
})
