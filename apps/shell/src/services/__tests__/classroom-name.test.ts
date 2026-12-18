import { describe, expect, it } from 'vitest'
import { classroomName } from '../home.service'

describe('classroomName', () => {
  it('keeps a section name that names the class', () => {
    expect(classroomName({ sectionName: 'Sunflower', sectionNumber: 'A', courseName: 'Grade 1', courseCode: null })).toBe('Sunflower')
  })

  it("never names a class by its register section's bare letter", () => {
    expect(classroomName({ sectionName: 'B', sectionNumber: 'B', courseName: 'Grade 7', courseCode: null })).toBe('Grade 7 B')
  })

  it('does not repeat the letter when the course already carries it', () => {
    expect(classroomName({ sectionName: 'B', sectionNumber: 'B', courseName: '7 B', courseCode: null })).toBe('7 B')
  })

  it('falls back to the course and the section when there is no section name', () => {
    expect(classroomName({ sectionName: '', sectionNumber: 'A', courseName: '', courseCode: 'SCI-5' })).toBe('SCI-5 A')
    expect(classroomName({ sectionName: '', sectionNumber: 'A', courseName: '', courseCode: null })).toBe('A')
  })
})
