import type { V2Role } from '../../../config/nav-v2'

/** The design also gives the desk to a librarian; the session does not name one yet. */
export const roles: V2Role[] = ['admin', 'principal']

export const units = { 'academics-library-desk': ['admin', 'principal'] }

/** On trial: shown on uat only (bundler/uat-build.ts). */
export const uatOnly = true
