// A student's Today in Nepali: its own words and digits come from the language files.
import { beforeAll, describe, expect, it } from 'vitest'
import { initI18n } from '@edforge/i18n'
import { localDigits } from '@edforge/date-utils'
import { longDay } from '../../long-day'
import { dueDays, studentToday, type Words } from '../model/student-today'

const i18n = initI18n()
const words: Words = { t: (key, values) => String(i18n.t(`portal:${key}`, values as never)), time: (v) => v, n: (v) => localDigits(String(v), 'ne') }

beforeAll(async () => {
  await i18n.changeLanguage('ne')
})

describe('a student’s Today in Nepali', () => {
  it('says the next class and the work due in Nepali', () => {
    const view = studentToday({
      periods: [{ classPeriodId: 'p1', periodName: null, startTime: '11:00', endTime: '11:45', sectionId: 's', sectionName: 'Grade 8 B', courseName: 'Math', room: null }],
      bell: [], teachers: new Map(), now: '10:48', words,
    })
    expect(view.card?.eyebrow).toBe('अर्को · १२ मिनेटमा')
    expect(dueDays([{ id: 'a', title: 'Lab', due: '2027-02-11' }], '2027-02-10', words)[0]?.title).toBe('१ गृहकार्य बुझाउनुपर्छ')
    expect(longDay('2027-02-10', 'ne')).toContain('२०२७')
  })
})
