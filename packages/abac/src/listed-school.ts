import { internalTenantHashes, isInternalTenant } from '@edforge/config/tenant-hash'

/** Whether the build's school list names this school: only then can an 'internal' flag be on, so only then are the server's switches needed. */
export function isListedSchool(tenantId: string | undefined): boolean {
  return isInternalTenant(tenantId, internalTenantHashes(import.meta.env.PUBLIC_INTERNAL_TENANT_HASHES))
}
