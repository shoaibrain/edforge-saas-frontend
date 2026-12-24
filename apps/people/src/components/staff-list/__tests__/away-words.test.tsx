import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { renderHook } from '@testing-library/react'
import { initI18n } from '@edforge/i18n'
import type { StaffCover } from '../../../lib/people'
import { useCoverWords } from '../away-words'

const free = (hasClassrooms?: boolean): StaffCover => ({ covered: [], uncovered: [], teaches: false, hasClassrooms })
const goesTo = (c: StaffCover) => renderHook(() => useCoverWords()).result.current.goesTo(c)

describe('useCoverWords: someone with nothing on today’s timetable', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })
  afterAll(async () => {
    await initI18n().changeLanguage('en')
  })

  it('says No classes today when they have classrooms', () => {
    expect(goesTo(free(true))).toBe('No classes today')
  })

  it('says No classes when they have no classrooms', () => {
    expect(goesTo(free(false))).toBe('No classes')
  })

  it('claims only today when the classrooms were not read', () => {
    expect(goesTo(free(undefined))).toBe('No classes today')
  })

  it('says both in Nepali', async () => {
    await initI18n().changeLanguage('ne')
    expect(goesTo(free(true))).toBe('आज कक्षा छैन')
    expect(goesTo(free(false))).toBe('कक्षा छैन')
  })
})
