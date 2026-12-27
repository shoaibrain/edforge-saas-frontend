/**
 * Reviewed exceptions to check 2b ("a page edited before it is built to its frame"), in reviewed.json.
 * A reviewer who compared the captures adds one: the PR, the exact head they read, the pages, and their
 * verdict file. The gate reads uat's copy, never the judged pull request's, so a PR cannot excuse itself.
 * An entry counts only while every file the branch changes, or changed at that head, is as it was there.
 */
import { readFileSync } from 'node:fs'

export const LIST = 'scripts/design-gate/reviewed.json'

export function readReviewed(path) {
  const list = JSON.parse(readFileSync(path, 'utf8'))
  for (const [i, e] of list.entries()) {
    const ok = Number.isInteger(e.pr) && /^[0-9a-f]{40}$/.test(e.head ?? '') && Array.isArray(e.pages) && e.pages.length && /^PR-\d+-[0-9a-f]+\.md$/.test(e.verdict ?? '') && e.verdict.startsWith(`PR-${e.pr}-${e.head.slice(0, 7)}`)
    if (!ok) throw new Error(`${LIST} entry ${i + 1}: needs "pr", the full "head", "pages" and that head's "verdict" file (PR-<pr>-<head>.md)`)
  }
  return list
}

/**
 * Page id -> the entry that excuses it. `files` are those the branch changes, `filesAt(rev)` those it
 * had changed at that commit, `blobAt(rev, file)` their content's id ('' when the file is not there),
 * `pr` the number when CI knows it.
 */
export function reviewedPages(list, { files, filesAt, blobAt, pr }) {
  const pages = new Map()
  for (const e of list) {
    if (pr && e.pr !== pr) continue
    if (blobAt(e.head, '') === '') continue
    // Reviewed files too: putting one back, or deleting a new one, takes it out of the branch's diff.
    if ([...new Set([...files, ...filesAt(e.head)])].some((f) => blobAt(e.head, f) !== blobAt('HEAD', f))) continue
    for (const page of e.pages) pages.set(page, e)
  }
  return pages
}

/**
 * Reviewed exceptions to check 2c ("a unit switched on before every capture of it is mapped"), in
 * switched-on.json: a checker read the page on uat's way in and named what still differs from its frame.
 * It holds for uat only and for a few days, so a release into main is judged without it.
 */
export const SWITCHED_ON = 'scripts/design-gate/switched-on.json'
export const MAX_DAYS = 7

const day = (text) => (/^\d{4}-\d{2}-\d{2}$/.test(text ?? '') ? Date.parse(`${text}T00:00:00Z`) : NaN)

export function readSwitchedOn(path) {
  const list = JSON.parse(readFileSync(path, 'utf8'))
  for (const [i, e] of list.entries()) {
    const days = (day(e.until) - day(e.from)) / 86_400_000
    const ok = typeof e.page === 'string' && e.page && !e.page.includes('--') && typeof e.checker === 'string' && e.checker.trim() && Number.isInteger(e.pr) && /^PR-\d+-[0-9a-f]{7,}\.md$/.test(e.verdict ?? '') && e.verdict.startsWith(`PR-${e.pr}-`) && days >= 0 && days <= MAX_DAYS
    if (!ok) throw new Error(`${SWITCHED_ON} entry ${i + 1}: needs "page", "checker", "pr", its "verdict" file (PR-<pr>-<head>.md), "from" and "until" (YYYY-MM-DD, at most ${MAX_DAYS} days apart)`)
  }
  return list
}

/**
 * Whether this run is on the way into uat, the only place an entry counts. CI says the target branch of a
 * pull request, or the branch pushed to; a run outside GitHub says it in BASE_BRANCH or its --base.
 */
export function intoUat(env, base) {
  if (env.GITHUB_ACTIONS) return (env.GITHUB_BASE_REF || env.GITHUB_REF_NAME) === 'uat'
  return env.BASE_BRANCH ? env.BASE_BRANCH === 'uat' : base === 'origin/uat'
}

/** Page id -> the entry that still holds on `today` (YYYY-MM-DD, UTC; "until" is its last day). */
export function switchedOn(list, today) {
  return new Map(list.filter((e) => e.from <= today && today <= e.until).map((e) => [e.page, e]))
}

/**
 * Drawn states nobody has built that a release may go out without, in undrawn.json: one capture each, with
 * the reason and the checker's verdict, for a few days. Only the release check reads it. An entry fails that
 * check once its date passes or its capture is mapped, so the list never outlives the gap it names.
 */
export const UNDRAWN = 'scripts/design-gate/undrawn.json'

export function readUndrawn(path) {
  const list = JSON.parse(readFileSync(path, 'utf8'))
  for (const [i, e] of list.entries()) {
    const days = (day(e.until) - day(e.from)) / 86_400_000
    const text = (v) => typeof v === 'string' && v.trim()
    const ok = text(e.id) && e.id.includes('--') && text(e.reason) && text(e.checker) && /^PR-\d+-[0-9a-f]{7,}\.md$/.test(e.verdict ?? '') && days >= 0 && days <= MAX_DAYS
    if (!ok) throw new Error(`${UNDRAWN} entry ${i + 1}: needs a capture "id", "reason", "checker", its "verdict" file (PR-<pr>-<head>.md), "from" and "until" (YYYY-MM-DD, at most ${MAX_DAYS} days apart)`)
  }
  return list
}

/** The ids that are excused on `today`, and what makes the check fail. `captures` maps a capture id to its map entry. */
export function undrawn(list, captures, today) {
  const ids = new Set()
  const problems = []
  for (const e of list) {
    const c = captures.get(e.id)
    if (!c) problems.push(`${e.id}: named in ${UNDRAWN}, but there is no such capture. Remove the entry`)
    else if (c.status !== 'not built yet') problems.push(`${e.id}: named in ${UNDRAWN}, but it is mapped now. Remove the entry`)
    else if (today > e.until) problems.push(`${e.id}: its exception in ${UNDRAWN} ended on ${e.until}`)
    else if (today >= e.from) ids.add(e.id)
  }
  return { ids, problems }
}
