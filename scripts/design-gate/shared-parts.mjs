/** The warning for a change that edits a shared part and a page together. A warning, never a failure. */
const PARTS = [
  { at: /^apps\/shell\/src\/components\/layout\//, owner: 'Build the dock and app frame' },
  { at: /^packages\/ui\/src\//, owner: 'Build the list and record layouts' },
]
const PAGE = /^apps\/[^/]+\/src\/pages\//
const MERGE_BATCH = /(^|\/)uat-batch/

export function sharedAndPage(files, branch = '') {
  if (MERGE_BATCH.test(branch) || !files.some((f) => PAGE.test(f))) return []
  return PARTS.flatMap(({ at, owner }) => {
    const hit = files.filter((f) => at.test(f))
    return hit.length
      ? [`warning: a shared part and a page change together. ${hit.join(', ')} belongs to "${owner}": send that owner one line and keep the part in their own change`]
      : []
  })
}
