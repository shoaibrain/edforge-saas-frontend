/**
 * S3-20 (L-16): one title rule for a classroom on every surface.
 */
import { describe, expect, it, vi } from 'vitest'
import { classroomSubtitle, classroomTitle, publishClassroomCrumb } from './classroom-title'

describe('classroomTitle', () => {
  it('is the classroom\'s own name', () => {
    expect(classroomTitle({ sectionName: ' Grade 7 A ', courseName: 'World Around Us', sectionNumber: 'A' })).toBe('Grade 7 A')
  })

  it('without one, its course and section, never the course alone', () => {
    expect(classroomTitle({ sectionName: '', courseName: 'Science', sectionNumber: 'Section 7 A' })).toBe('Science 7 A')
    expect(classroomTitle({ courseName: 'Science', sectionNumber: 'Science 7A' })).toBe('Science 7A')
  })
})

describe('classroomSubtitle', () => {
  it('is grade · class teacher', () => {
    expect(classroomSubtitle({ grade: 'Grade 7', subject: 'Science', teacher: 'Sita Rai' }, 'No teacher')).toBe('Grade 7 · Sita Rai')
  })

  it('the subject stands in while the grade is unknown, and the class teacher is named even when there is none', () => {
    expect(classroomSubtitle({ grade: null, subject: 'Science', teacher: '' }, 'No teacher')).toBe('Science · No teacher')
    expect(classroomSubtitle({}, 'No teacher')).toBe('No teacher')
  })
})

describe('publishClassroomCrumb', () => {
  it('names the classroom\'s URL segment for the breadcrumb', () => {
    const seen = vi.fn()
    const on = (e: Event) => seen((e as CustomEvent).detail)
    window.addEventListener('edforge:crumb', on)
    publishClassroomCrumb('sec-1', 'Grade 7 A')
    publishClassroomCrumb('sec-1', '')
    window.removeEventListener('edforge:crumb', on)
    expect(seen).toHaveBeenCalledTimes(1)
    expect(seen).toHaveBeenCalledWith({ segment: 'sec-1', label: 'Grade 7 A' })
  })
})
