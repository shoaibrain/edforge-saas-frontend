/** Every classroom's class. Until both lists are in, rows would be drawn and then regrouped, so the page waits. */
import { useMemo } from 'react'
import { useCourseList, useEveryPage, useSectionList } from '@edforge/api-client/hooks'
import { classesOf } from './classes'

export function useClasses(schoolId: string) {
  const rooms = useEveryPage(useSectionList(schoolId, { limit: 200 }))
  const courses = useEveryPage(useCourseList(schoolId, { limit: 200 }))
  const classes = useMemo(
    () => classesOf(rooms.rows, new Map(courses.rows.map((c) => [c.courseId, c.gradeLevels]))),
    [rooms.rows, courses.rows],
  )
  return { classes, rooms, courses }
}
