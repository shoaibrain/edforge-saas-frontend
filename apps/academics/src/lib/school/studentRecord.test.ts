import { describe, expect, it } from 'vitest'
import { homeClassroom } from './studentRecord'

describe('the student record helpers', () => {
  it('finds the classroom without a subject, or the only one, and never guesses', () => {
    const home = { classroomId: 'h', name: 'Grade 5 A' }
    const maths = { classroomId: 'm', name: '5 A Maths', subject: 'Maths' }
    const english = { classroomId: 'e', name: '5 A English', subject: 'English' }
    expect(homeClassroom([maths, home])).toBe(home)
    expect(homeClassroom([maths])).toBe(maths)
    expect(homeClassroom([maths, english])).toBeNull()
    expect(homeClassroom(undefined)).toBeNull()
  })
})
