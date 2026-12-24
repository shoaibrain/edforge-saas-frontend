import { internalTenantIds } from '@edforge/config/acad-flags'
import { SAMPLE_BUILD } from './sample-build'

const INTERNAL_TENANT_IDS = internalTenantIds(import.meta.env.VITE_INTERNAL_TENANT_IDS)

/** True only in the mocked-API capture build, signed in to its sample school: a 'sample' flag's rule, for what is not a flag. */
export function isSampleCapture(signedInTo: () => string | undefined): boolean {
  // Asked first, so a real build never even reads who is signed in.
  if (!SAMPLE_BUILD) return false
  const tenantId = signedInTo()
  return !!tenantId && INTERNAL_TENANT_IDS.includes(tenantId)
}
