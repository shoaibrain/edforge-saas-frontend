/**
 * What the pull request didn't cause. A capture, finding or switched-off proof that fails exactly the same way
 * on the app built without the change (uat's) is reported, not counted. "Exactly the same" is the point: a
 * capture the change moved at all, for better or worse, is judged in full, so a page being built gets no
 * allowance from the page it replaces. A run whose HEAD is already in the base (uat into main) excuses nothing.
 */

/** Two builds of one page under the pinned clock score alike; these absorb rendering noise only. */
export const STRUCTURE_NOISE = 0.5
export const PIXEL_NOISE = 1

const differences = (row) => [...new Set(row.structure.failed.map((c) => JSON.stringify([c.name, Boolean(c.critical), c.react ?? null])))].sort().join('\n')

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
