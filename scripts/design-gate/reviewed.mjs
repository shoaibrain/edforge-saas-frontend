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
