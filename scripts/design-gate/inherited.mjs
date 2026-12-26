/**
 * What the pull request didn't cause. A capture, finding or switched-off proof that fails exactly the same way
 * on the app built without the change (uat's) is reported, not counted. A capture must also be drawn the same. "Exactly the same" is the point: a
 * capture the change moved at all, for better or worse, is judged in full, so a page being built gets no
 * allowance from the page it replaces. Only a capture the base already mapped, with its map entry unchanged,
 * can be excused: mapping a page means passing it. A run whose HEAD is already in the base (uat into main)
 * excuses nothing.
 */

import { readFileSync } from 'node:fs'
import { join } from 'node:path'

/** Two builds of one page under the pinned clock score alike; these absorb rendering noise only. */
export const STRUCTURE_NOISE = 0.5
export const PIXEL_NOISE = 1

/** React's generated ids differ between two builds of one page. */
export const stripIds = (text) => text.replace(/_[rR]_[0-9a-zA-Z]*_|:r[0-9a-z]+:|«r[0-9a-z]+»/g, '_id_')

/** Both sides of each failed check: what the design has that the page lacks is only on the design side. */
const differences = (row) => stripIds([...new Set(row.structure.failed.map((c) => JSON.stringify([c.name, Boolean(c.critical), c.design ?? null, c.react ?? null, c.full ?? null])))].sort().join('\n'))

/** True when the base mapped this capture (`id` or `id@persona`) and the change left its map entry alone. */
export function mappedBefore(headMap, baseMap, id) {
  const [, key, persona] = id.match(/^(.*?)(?:@(?!golden-)(.*))?$/)
  const before = baseMap?.screens?.[key]
  if (!before || JSON.stringify(before) !== JSON.stringify(headMap?.screens?.[key])) return false
  const status = persona ? before.as?.[persona] : before.status
  return status !== undefined && status !== 'not built yet'
}

/**
 * True when both builds drew the same screenshot, byte for byte. The checks do not read everything on a
 * page (a skeleton's column header), so equal scores alone would let such a change through.
 */
export function sameCapture(headDir, head, baseDir, base) {
  const image = (dir, row) => {
    try {
      return readFileSync(join(dir, row.files.react))
    } catch {
      return null
    }
  }
  const a = image(headDir, head)
  return a !== null && image(baseDir, base)?.equals(a) === true
}

/** True when a parity row came out the same on both builds. An error or a missing score is never "the same". */
export function sameResult(head, base) {
  if (!head?.structure || !base?.structure || head.error || base.error) return false
  return (
    differences(head) === differences(base) &&
    Math.abs(head.structure.score - base.structure.score) <= STRUCTURE_NOISE &&
    Math.abs(head.score - base.score) <= PIXEL_NOISE
  )
}

/** Splits `head` into what `base` also says (each base line excuses one head line) and what is new. */
export function splitLines(head, base) {
  const left = new Map()
  for (const l of base) left.set(l, (left.get(l) ?? 0) + 1)
  const inherited = []
  const own = []
  for (const l of head) {
    const n = left.get(l) ?? 0
    if (n) left.set(l, n - 1)
    ;(n ? inherited : own).push(l)
  }
  return { inherited, own }
}

/**
 * What a map entry says is not captured. Kept apart so a line the base map already gives is not counted
 * against a change that left the entry alone. A capture that waits for a role is listed elsewhere.
 */
export function notCaptured(e, waits = false) {
  const lines = !waits && (e.status === 'not built yet' || !e.route || !e.persona) ? [`${e.key}: not captured (needs a route, a persona and a status other than "not built yet")`] : []
  for (const [p, st] of Object.entries(e.as ?? {})) if (st === 'not built yet') lines.push(`${e.key}@${p}: not captured (its "as" status for ${p} is "not built yet")`)
  return lines
}

/** An exception lists only a capture the base map does not have: one it has is never unbuilt for free. */
export const mayWaive = (key, waived, baseMap) => waived && !(key in baseMap.screens)

/** The mocked build's environment, as .github/workflows/design-build.yml sets it (inherited.test.ts holds the two together). */
export const BUILD_ENV = {
  VITE_COGNITO_USER_POOL_ID: 'us-west-2_e2e000',
  VITE_COGNITO_CLIENT_ID: 'e2eclient000',
  VITE_COGNITO_DOMAIN: 'e2e.auth.local',
  VITE_COGNITO_REGION: 'us-west-2',
  VITE_REDIRECT_SIGN_IN: 'http://localhost:3000/',
  VITE_REDIRECT_SIGN_OUT: 'http://localhost:3000/',
  VITE_API_URL: 'http://localhost:9999',
  CI: '1',
}
