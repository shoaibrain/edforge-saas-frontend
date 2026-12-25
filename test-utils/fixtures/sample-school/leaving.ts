/**
 * The pupil the approved "A student leaves" screen is drawn on
 * (pending-leaving-leave-school). Made up, and served only by his own id: he is
 * on no roll, list, family or count, so no other screen changes.
 */
import { studentDto, studentNamed } from './index'

const id = '1eaf0000-0000-4000-8000-000000000001'

export const LEAVING_PUPIL = {
  ...studentDto(studentNamed('Ethan Carter')),
  studentId: id,
  firstName: 'Preston',
  lastName: 'Sullivan',
  fullName: 'Preston Sullivan',
  studentNumber: 'ID 2024-0517',
  guardians: [],
}
