/**
 * `GET /users/:id/display-name` (identity): the narrow, tenant-scoped lookup
 * that returns only a user's display name. Finance uses it to show who
 * recorded or changed something instead of a raw user id.
 */

import { apiGet } from '@edforge/api-client'

export async function getUserDisplayName(userId: string): Promise<string | null> {
  const res = await apiGet<{ userId: string; displayName: string | null }>(
    `/users/${encodeURIComponent(userId)}/display-name`,
  )
  return res?.displayName ?? null
}
