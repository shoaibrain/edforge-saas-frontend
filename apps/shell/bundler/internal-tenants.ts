import { tenantHash } from '@edforge/config/tenant-hash'

const RAW = 'VITE_INTERNAL_TENANT_IDS'

/**
 * The internal tenant list as the app may see it: each id turned into a one-way hash, and the raw
 * list taken out of the defines loadEnv made (a VITE_ variable is otherwise written into the bundle).
 */
export function internalTenantDefines(publicVars: Record<string, string>, env: NodeJS.ProcessEnv = process.env): Record<string, string> {
  const fromFile = publicVars[`import.meta.env.${RAW}`]
  const raw = env[RAW] ?? (fromFile ? (JSON.parse(fromFile) as string) : '')
  const out = Object.fromEntries(Object.entries(publicVars).filter(([key]) => !key.endsWith(`.${RAW}`)))
  const hashes = raw.split(',').map((id) => id.trim()).filter(Boolean).map(tenantHash)
  return { ...out, 'import.meta.env.PUBLIC_INTERNAL_TENANT_HASHES': JSON.stringify(hashes.join(',')) }
}
