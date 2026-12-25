/**
 * The pupil the approved "A student leaves" screen is drawn on
 * (pending-leaving-leave-school). Made up, and served only by his own id: he is
 * on no roll, list, family or count, so no other screen changes.
 */
import { SAMPLE, studentDto } from './index'

const id = '1eaf0000-0000-4000-8000-000000000001'

export const LEAVING_PUPIL = {
  // Built on a Grade 9 record, the grade he is drawn in.
  ...studentDto(SAMPLE.students.find((s) => s.gradeLevel.endsWith('9'))!),
  studentId: id,
  firstName: 'Preston',
  lastName: 'Sullivan',
  fullName: 'Preston Sullivan',
  studentNumber: 'ID 2025-0057',
  dateOfBirth: '2013-09-22',
  guardians: [],
}
