import type { V2Role } from '../../../config/nav-v2'

/** Fees is on; the Pay sheet stays off until online payment to families is live. */
export const roles: V2Role[] = ['parent']

export const units = {
  'finance-parent-fees': ['parent'],
  'finance-parent-pay': [] as V2Role[],
}

/** On trial: shown on uat only (bundler/uat-build.ts). */
export const uatOnly = true
