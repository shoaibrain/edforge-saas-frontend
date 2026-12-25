import { describe, expect, it } from 'vitest'
import { dayEventItems, type DatedEvent } from '../day-events'

const event = (more: Partial<DatedEvent>): DatedEvent => ({ date: '2027-02-10', eventType: 'school_program', audience: 'all', category: 'cultural', description: 'Assembly', isAllDay: false, startTime: '10:00', endTime: '10:45', ...more }) as DatedEvent
const titles = (events: DatedEvent[], personas: string[], grades: string[] | null = null) => dayEventItems(events, { personas, grades }).map((item) => item.title)
const one = (more: Partial<DatedEvent>, viewer: { personas: string[]; staffId?: string; grades?: string[] | null }) => dayEventItems([event(more)], { grades: null, ...viewer })[0]

describe('dayEventItems', () => {
  it('says whose each one is only to a parent with two or more children', () => {
    const children = [{ name: 'Ethan', grade: '8' }, { name: 'Anna', grade: '5' }]
    const events = [event({ description: 'Science', gradeLevelScope: ['8'] }), event({ description: 'Assembly' })]
    expect(dayEventItems(events, { personas: ['parent'], grades: ['8', '5'], children }).map((item) => item.whose)).toEqual(['Ethan', 'Whole school'])
    expect(dayEventItems(events, { personas: ['parent'], grades: ['8'], children: children.slice(0, 1) }).map((item) => item.whose)).toEqual([undefined, undefined])
  })

  it('leaves out what has no hour or no name, for the year already says it', () => {
    expect(titles([event({}), event({ isAllDay: true }), event({ startTime: undefined }), event({ description: undefined }), event({ eventType: 'holiday' })], ['admin'])).toEqual(['Assembly'])
  })

  it('shows each person what is theirs', () => {
    const all = [
      event({ description: 'Assembly' }),
      event({ description: 'Staff meeting', audience: 'faculty', category: 'professional_development' }),
      event({ description: 'Exams due', audience: 'faculty', category: 'assessment' }),
      event({ description: 'Admissions visit', category: 'administrative' }),
      event({ description: 'Meetings', eventType: 'conference_day', audience: 'parents' }),
      event({ description: 'Exam', eventType: 'exam_window' }),
      event({ description: 'Grading review', audience: 'faculty', gradeLevelScope: ['10'] }),
    ]
    expect(titles(all, ['principal'])).toEqual(['Assembly', 'Staff meeting', 'Exams due', 'Admissions visit', 'Meetings', 'Exam', 'Grading review'])
    expect(titles(all, ['teacher'], ['10'])).toEqual(['Assembly', 'Staff meeting', 'Exams due', 'Meetings', 'Exam', 'Grading review'])
    expect(titles(all, ['nurse'])).toEqual(['Staff meeting'])
    expect(titles(all, ['parent'], ['8'])).toEqual(['Assembly', 'Meetings', 'Exam'])
    expect(titles(all, ['student'], ['8'])).toEqual(['Assembly', 'Exam'])
  })

  it('leaves other grades’ events out, and none for whoever sees them all', () => {
    const visit = [event({ description: 'Grade 3 visit', gradeLevelScope: ['3'] }), event({ description: 'Everyone' })]
    expect(titles(visit, ['teacher'], ['9'])).toEqual(['Everyone'])
    expect(titles(visit, ['parent'], ['3', '8'])).toEqual(['Grade 3 visit', 'Everyone'])
    expect(titles(visit, ['principal'])).toEqual(['Grade 3 visit', 'Everyone'])
  })

  it('files each under its layer; a family has no Staff layer', () => {
    expect(one({ eventType: 'conference_day', audience: 'parents' }, { personas: ['admin'] })!.kind).toBe('meeting')
    expect(one({ eventType: 'conference_day', audience: 'parents' }, { personas: ['parent'] })!.kind).toBe('school')
    expect(one({ audience: 'faculty', category: 'assessment' }, { personas: ['teacher'] })!.kind).toBe('deadline')
    expect(one({ eventType: 'exam_window' }, { personas: ['student'] })!.kind).toBe('exam')
  })

  it('shortens a title for a month’s cell only where there is something to leave out', () => {
    const short = (description: string) => one({ description }, { personas: ['admin'] })!.short
    expect(['Clubs: art and chess', 'Exams, Grades 9 to 12', 'Assembly, Kindergarten to Grade 7', 'Fire drill'].map(short)).toEqual(['Clubs', 'Exams, 9 to 12', 'Assembly, K to 7', undefined])
  })

  it('says how many are expected and who runs it', () => {
    const who = (more: Partial<DatedEvent>) => one(more, { personas: ['admin'] })!.who
    const staff = ['Monica Jenkins', 'Paul Rivera', 'Walter Lawson'].map((name, i) => ({ staffId: `s${i}`, name }))
    expect(who({ expectedHeadcount: 1, audience: 'students' })).toBe('1 student')
    expect(who({ expectedHeadcount: 46, audience: 'parents', eventType: 'conference_day' })).toBe('46 families')
    expect(who({ responsibleStaff: staff.slice(0, 2) })).toBe('Monica Jenkins and Paul Rivera')
    expect(who({ responsibleStaff: staff })).toBe('Monica Jenkins and Paul Rivera and 1 more')
    // A name the server could not find is left out, not guessed at.
    expect(who({ responsibleStaff: [{ staffId: 's9' }] })).toBeUndefined()
  })

  it('marks what is the person’s own', () => {
    const run = { responsibleStaff: [{ staffId: 's1', name: 'Monica Jenkins' }] }
    expect(one(run, { personas: ['teacher'], staffId: 's1' })!.mine).toBe(true)
    expect(one(run, { personas: ['teacher'], staffId: 's2' })!.mine).toBeUndefined()
    expect(one({ audience: 'faculty', category: 'professional_development' }, { personas: ['principal'] })!.mine).toBe(true)
    expect(one({ audience: 'faculty', category: 'assessment' }, { personas: ['principal'] })!.mine).toBeUndefined()
    expect(one({ audience: 'faculty', category: 'assessment' }, { personas: ['teacher'] })!.mine).toBe(true)
  })
})
