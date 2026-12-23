/**
 * Which Today a person gets. The locked design draws one lens per persona; a
 * person who is several reads the first of PERSONAS that has a lens. A
 * persona with Today in its dock but no drawn lens gets none until it is
 * drawn (design gap: librarian, warden, driver, helper).
 */
import { PERSONAS, type Persona } from '@edforge/abac'

export type TodayLens = 'leader' | 'teacher' | 'accountant' | 'nurse' | 'parent' | 'counselor' | 'staff' | 'student'

export interface LensChoice {
  lens: TodayLens
  persona: Persona
  /** The vice principal reads the principal's day without the money group (R-9). */
  money: boolean
}

const LENS: Partial<Record<Persona, TodayLens>> = {
  admin: 'leader',
  principal: 'leader',
  'vice-principal': 'leader',
  accountant: 'accountant',
  teacher: 'teacher',
  nurse: 'nurse',
  counselor: 'counselor',
  staff: 'staff',
  parent: 'parent',
  student: 'student',
}

export function chooseLens(personas: readonly Persona[]): LensChoice | null {
  const persona = PERSONAS.find((p) => personas.includes(p) && LENS[p])
  if (!persona) return null
  return { lens: LENS[persona]!, persona, money: persona === 'admin' || persona === 'principal' }
}
