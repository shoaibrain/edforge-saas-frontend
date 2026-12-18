import type { ApprovalInboxActionDto, ApprovalInboxItemDto, FinanceApprovalItem } from '@aibrains/shared-types'
import { storageOwner } from '@edforge/config/user-storage'
import type { RequestIdSpace, RequestPersonId, TwoPersonRequestAction, TwoPersonRequestState } from './TwoPersonRequest'

/**
 * The API has no `viewerActions`. These derive the kit's actions from the
 * fields the server does send, and hand back the exact route to call.
 *
 * - The approvals inbox (`GET /academics/approvals/inbox`) lists what waits for
 *   the caller's decision; each item carries `approve` and, when it can be
 *   turned down, `reject`, each a `{ method, path, body? }` to call as is.
 * - Finance approvals (`GET /finance/schools/{id}/approvals`) carry
 *   `canApprove` / `canDecline`, worked out by the same rules the routes apply.
 *
 * Neither read says who may withdraw: a flow that offers it adds 'withdraw'
 * from its own record (for example a leave the caller may cancel).
 *
 * Who proposed it, and in which id space:
 * - inbox `staff_leave`: `staffLeave.staffId`, a `staff` id. The other inbox
 *   kinds name no proposer (a guardian's leave, a results publish, a form).
 * - finance: `requestedBy`, a `user` id (the services' user id).
 * - the signed-in person in the shell: `storageOwner().userId`, a `cognito-sub` id.
 * Neither read says whether the caller proposed the item, except that a refund's
 * `canApprove` is never true for the caller's own request.
 */

type InboxActions = Pick<ApprovalInboxItemDto, 'approve' | 'reject'>

export function viewerActionsFromInboxItem(item: InboxActions): TwoPersonRequestAction[] {
  const actions: TwoPersonRequestAction[] = []
  if (item.approve?.path) actions.push('approve')
  if (item.reject?.path) actions.push('decline')
  return actions
}

/** The route the inbox item names for an action: call exactly that. */
export function inboxRouteFor(item: InboxActions, action: 'approve' | 'decline'): ApprovalInboxActionDto | undefined {
  const route = action === 'approve' ? item.approve : item.reject
  return route?.path ? route : undefined
}

/** Who proposed an inbox item: the staff member asking for leave, as a `staff` id. */
export function proposerIdFromInboxItem(item: Pick<ApprovalInboxItemDto, 'staffLeave'>): RequestPersonId | undefined {
  return item.staffLeave?.staffId ? { id: item.staffLeave.staffId, idSpace: 'staff' } : undefined
}

type FinanceActions = Pick<FinanceApprovalItem, 'canApprove' | 'canDecline'>

export function viewerActionsFromFinanceApproval(item: FinanceActions): TwoPersonRequestAction[] {
  const actions: TwoPersonRequestAction[] = []
  if (item.canApprove === true) actions.push('approve')
  if (item.canDecline === true) actions.push('decline')
  return actions
}

/** The route a finance approval names for an action, only when the server allows it. */
export function financeApprovalRouteFor(
  item: FinanceActions & Pick<FinanceApprovalItem, 'approve' | 'decline'>,
  action: 'approve' | 'decline',
): FinanceApprovalItem['approve'] | undefined {
  if (action === 'approve') return item.canApprove === true ? item.approve : undefined
  return item.canDecline === true ? item.decline : undefined
}

/** Who proposed a finance approval: `requestedBy`, the services' `user` id. */
export function proposerIdFromFinanceApproval(item: Pick<FinanceApprovalItem, 'requestedBy'>): RequestPersonId | undefined {
  return item.requestedBy ? { id: item.requestedBy, idSpace: 'user' } : undefined
}

/**
 * The server's word on the proposer, where a finance approval carries one: a
 * refund's `canApprove` is never true for the caller's own request, so `true`
 * there means the caller did not propose it. Anything else says nothing.
 */
export function viewerIsProposerFromFinanceApproval(item: Pick<FinanceApprovalItem, 'kind' | 'canApprove'>): false | undefined {
  return item.kind === 'refund' && item.canApprove === true ? false : undefined
}

/** The signed-in person as the shell knows them: the token's `sub`, a `cognito-sub` id. */
export function signedInViewer(): RequestPersonId | null {
  const owner = storageOwner()
  return owner?.userId ? { id: owner.userId, idSpace: 'cognito-sub' } : null
}

const ID_SPACES: readonly RequestIdSpace[] = ['user', 'staff', 'cognito-sub']

const FORMAT_CHARACTERS = /\p{Cf}/gu

/**
 * Close to Unicode's NFKC_Casefold: NFKC, then format characters (zero-width
 * space and joiners, BOM, bidi marks, soft hyphen) dropped, then a full case
 * fold by upper-then-lower casing, so "ß" equals "SS" and "ς" equals "Σ".
 * Locale-free on purpose: a Turkish dotless "ı" never equals "i".
 */
function normalizeRequestPersonId(id: string | undefined): string | undefined {
  if (id === undefined) return undefined
  const folded = id.normalize('NFKC').replace(FORMAT_CHARACTERS, '').toUpperCase().toLowerCase()
  const normalized = folded.normalize('NFKC').replace(FORMAT_CHARACTERS, '').trim()
  return normalized || undefined
}

function comparableId(id: string | undefined, idSpace: RequestIdSpace | undefined): { id: string; idSpace: RequestIdSpace } | undefined {
  const normalized = normalizeRequestPersonId(id)
  return normalized && idSpace && ID_SPACES.includes(idSpace) ? { id: normalized, idSpace } : undefined
}

/**
 * Whether the signed-in person proposed the request: `true` when they did,
 * `false` when they did not, `undefined` when the kit can't tell. The kit shows
 * approve and decline only for `false` and withdraw only for `true`.
 *
 * - The server's `viewerIsProposer: true` wins over any ids.
 * - Ids count only when both are present and declared in the same id space;
 *   they are compared after `normalizeRequestPersonId`, and an id that is
 *   blank once normalized counts as absent.
 * - The server's `viewerIsProposer: false` holds unless the ids say the
 *   viewer is the proposer; the two then disagree and the answer is `undefined`.
 */
export function resolveViewerIsProposer(
  request: Pick<TwoPersonRequestState, 'proposedBy' | 'viewerIsProposer'>,
  viewer?: RequestPersonId | null,
): boolean | undefined {
  if (request.viewerIsProposer === true) return true
  const theirs = comparableId(request.proposedBy.id, request.proposedBy.idSpace)
  const mine = comparableId(viewer?.id, viewer?.idSpace)
  const sameId = theirs && mine && theirs.idSpace === mine.idSpace ? theirs.id === mine.id : undefined
  if (request.viewerIsProposer === false) return sameId === true ? undefined : false
  return sameId
}
