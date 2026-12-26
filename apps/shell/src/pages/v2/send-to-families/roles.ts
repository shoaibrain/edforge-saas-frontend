import type { V2Role } from '../../../config/nav-v2'

/** Who writes notices: the office and the school’s leaders. The route draws the refusal for everyone else. */
export const roles: V2Role[] = ['admin', 'principal', 'vice-principal', 'staff']

/** The form view joins when it is built. */
export const units = {
  'final-notices-compose': ['admin', 'principal', 'vice-principal', 'staff'],
}
