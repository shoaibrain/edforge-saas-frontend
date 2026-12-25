import type { V2Role } from '../../../config/nav-v2'

/** Who writes notices and makes forms: the office and the school’s leaders. The route draws the refusal for everyone else. */
export const roles: V2Role[] = ['admin', 'principal', 'vice-principal', 'staff']

export const units = {
  'final-notices-compose': ['admin', 'principal', 'vice-principal', 'staff'],
  // Off until every capture is mapped and passes the design check; then its own small PR switches it on.
  'pending-forms-compose': [],
}
