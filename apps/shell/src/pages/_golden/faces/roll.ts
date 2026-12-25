/** The Faces golden page's class: Grade 8 B as the locked `academics-classes-rollcall` frame draws it. */
import type { AttendanceRollEntry } from '@edforge/ui'

export const FACES_STATES = ['default', 'saved', 'empty', 'offline', 'notes', 'saving', 'changing', 'save-error'] as const
export type FacesState = (typeof FACES_STATES)[number]

const CLASS = [
  'Ethan Carter', 'Penelope Cooper', 'Zoe Morris', 'Damian Russell', 'Olivia Gordon', 'Owen Wright', 'Aurora Singh', 'Simon Myers', 'Ava Hernandez',
  'Wyatt Campbell', 'Naomi Thompson', 'Omar White', 'Jack Morgan', 'Rafael Barnes', 'Gabriel Ortiz', 'Damian Collins', 'Isaac Powell',
]
const ON_LEAVE = 2
const OWEN = 5
const SIMON = 7
const WYATT = 9
const NAOMI = 10
export const TIME_ZONE = 'America/Denver'
export const at = (hm: string) => `2027-02-10T${hm}:00-07:00`

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n + 1).padStart(12, '0')}`

export function facesRoll(state: FacesState): AttendanceRollEntry[] {
  if (state === 'empty') return []
  return CLASS.flatMap((name, i): AttendanceRollEntry[] => {
    if (i === ON_LEAVE) return []
    const e: AttendanceRollEntry = { personId: uuid(i), name, firstName: name.split(' ')[0], rollNumber: i + 1, photoUrl: null, attendanceEventCategoryDescriptor: 'In Attendance' }
    if (i === OWEN) return [{ ...e, attendanceEventCategoryDescriptor: 'Tardy', arrivalTime: at('09:36') }]
    if (i === SIMON) return [state === 'changing' ? { ...e, attendanceEventCategoryDescriptor: 'Tardy', arrivalTime: at('10:46') } : { ...e, attendanceEventCategoryDescriptor: 'Unexcused Absence' }]
    if (state === 'notes' && i === NAOMI) return [{ ...e, note: 'Absent yesterday' }]
    if (state === 'notes' && i === WYATT) return [{ ...e, note: 'Family note' }]
    return [e]
  })
}

