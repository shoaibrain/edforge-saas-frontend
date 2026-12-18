import type { ApprovalInboxActionDto, ApprovalInboxItemDto, FinanceApprovalItem } from '@aibrains/shared-types'
import type { TwoPersonRequestAction, TwoPersonRequestState } from './TwoPersonRequest'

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

/**
 * Whether the signed-in person proposed the request, from server identity only:
 * the server's flag, or the proposer's id against the signed-in person's id.
 * `undefined` when neither is known; the kit then treats the viewer as one who
 * may not decide.
 */
export function resolveViewerIsProposer(request: TwoPersonRequestState, viewerId?: string | null): boolean | undefined {
  const byId = viewerId && request.proposedBy.id ? request.proposedBy.id === viewerId : undefined
  if (request.viewerIsProposer === true || byId === true) return true
  if (request.viewerIsProposer === false || byId === false) return false
  return undefined
}
