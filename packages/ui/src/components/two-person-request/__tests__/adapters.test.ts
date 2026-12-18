import { afterEach, describe, expect, it } from 'vitest'
import { approvalInboxItemSchema, financeApprovalItemSchema, type ApprovalInboxItemDto, type FinanceApprovalItem } from '@aibrains/shared-types'
import { setStorageOwnerSource } from '@edforge/config/user-storage'
import {
  financeApprovalRouteFor,
  inboxRouteFor,
  proposerIdFromFinanceApproval,
  proposerIdFromInboxItem,
  resolveViewerIsProposer,
  signedInViewer,
  viewerActionsFromFinanceApproval,
  viewerActionsFromInboxItem,
  viewerIsProposerFromFinanceApproval,
} from '../adapters'

const leaveItem: ApprovalInboxItemDto = approvalInboxItemSchema.parse({
  kind: 'staff_leave',
  id: 'lv-1',
  title: 'Anjali Tamang, personal leave',
  since: '2026-12-16T04:15:00Z',
  approve: { method: 'PATCH', path: '/staff/leave/lv-1', body: { status: 'approved' } },
  reject: { method: 'PATCH', path: '/staff/leave/lv-1', body: { status: 'rejected' } },
  staffLeave: { staffId: 's-anjali', staffName: 'Anjali Tamang', leaveType: 'personal', startDate: '2026-12-18', endDate: '2026-12-20', totalDays: 2 },
})

const refund = (canApprove: boolean, canDecline: boolean, kind: FinanceApprovalItem['kind'] = 'refund'): FinanceApprovalItem =>
  financeApprovalItemSchema.parse({
    kind,
    id: 'rf-1',
    summary: 'Left the bus route',
    studentIds: ['st-1'],
    amount: 2000,
    currency: 'NPR',
    requestedBy: 'u-kishor',
    requestedAt: '2026-12-17T04:15:00Z',
    canApprove,
    canDecline,
    approve: { method: 'POST', path: '/finance/schools/sc-1/refunds/rf-1/approve' },
    decline: { method: 'POST', path: '/finance/schools/sc-1/refunds/rf-1/reject' },
  })

describe('viewerActionsFromInboxItem', () => {
  it('offers approve and decline when the item names both routes', () => {
    expect(viewerActionsFromInboxItem(leaveItem)).toEqual(['approve', 'decline'])
  })

  it('offers approve only when the item has no reject route', () => {
    const results = approvalInboxItemSchema.parse({ kind: 'results_publish', id: 'ex-1', title: 'Second terminal results', approve: { method: 'POST', path: '/academics/exams/ex-1/publish' } })
    expect(viewerActionsFromInboxItem(results)).toEqual(['approve'])
  })

  it('never offers withdraw', () => {
    expect(viewerActionsFromInboxItem(leaveItem)).not.toContain('withdraw')
  })

  it('hands back exactly the route and body to call', () => {
    expect(inboxRouteFor(leaveItem, 'approve')).toEqual({ method: 'PATCH', path: '/staff/leave/lv-1', body: { status: 'approved' } })
    expect(inboxRouteFor(leaveItem, 'decline')).toEqual({ method: 'PATCH', path: '/staff/leave/lv-1', body: { status: 'rejected' } })
    expect(inboxRouteFor({ approve: leaveItem.approve }, 'decline')).toBeUndefined()
  })
})

describe('viewerActionsFromFinanceApproval', () => {
  it('follows canApprove and canDecline', () => {
    expect(viewerActionsFromFinanceApproval(refund(true, true))).toEqual(['approve', 'decline'])
    expect(viewerActionsFromFinanceApproval(refund(false, true))).toEqual(['decline'])
    expect(viewerActionsFromFinanceApproval(refund(false, false))).toEqual([])
  })

  it('hands back a route only when the server allows the action', () => {
    expect(financeApprovalRouteFor(refund(true, false), 'approve')).toEqual({ method: 'POST', path: '/finance/schools/sc-1/refunds/rf-1/approve' })
    expect(financeApprovalRouteFor(refund(true, false), 'decline')).toBeUndefined()
    expect(financeApprovalRouteFor(refund(false, true), 'decline')).toEqual({ method: 'POST', path: '/finance/schools/sc-1/refunds/rf-1/reject' })
  })
})

describe('who proposed it, and in which id space', () => {
  afterEach(() => setStorageOwnerSource(() => null))

  it('names a staff leave’s proposer by staff id', () => {
    expect(proposerIdFromInboxItem(leaveItem)).toEqual({ id: 's-anjali', idSpace: 'staff' })
  })

  it('names no proposer for inbox kinds that carry none', () => {
    const results = approvalInboxItemSchema.parse({ kind: 'results_publish', id: 'ex-1', title: 'Second terminal results', approve: { method: 'POST', path: '/academics/exams/ex-1/publish' } })
    expect(proposerIdFromInboxItem(results)).toBeUndefined()
  })

  it('names a finance approval’s proposer by user id', () => {
    expect(proposerIdFromFinanceApproval(refund(true, true))).toEqual({ id: 'u-kishor', idSpace: 'user' })
  })

  it('takes a refund’s canApprove as the server’s word that the caller did not ask for it, and nothing else', () => {
    expect(viewerIsProposerFromFinanceApproval(refund(true, true))).toBe(false)
    expect(viewerIsProposerFromFinanceApproval(refund(false, true))).toBeUndefined()
    expect(viewerIsProposerFromFinanceApproval(refund(true, true, 'agreement'))).toBeUndefined()
  })

  it('names the signed-in person by Cognito sub, which matches no id the API sends', () => {
    expect(signedInViewer()).toBeNull()
    setStorageOwnerSource(() => ({ userId: 'u-kishor', tenantId: 't-1' }))
    const viewer = signedInViewer()
    expect(viewer).toEqual({ id: 'u-kishor', idSpace: 'cognito-sub' })
    const proposedBy = { ...proposerIdFromFinanceApproval(refund(false, true)), firstName: 'Kishor', fullName: 'Kishor KC' }
    expect(resolveViewerIsProposer({ proposedBy }, viewer)).toBeUndefined()
  })

  it('never compares a staff id with a user id', () => {
    const proposedBy = { ...proposerIdFromInboxItem(leaveItem), firstName: 'Anjali', fullName: 'Anjali Tamang' }
    expect(resolveViewerIsProposer({ proposedBy }, { id: 's-anjali', idSpace: 'user' })).toBeUndefined()
    expect(resolveViewerIsProposer({ proposedBy }, { id: 'S-ANJALI', idSpace: 'staff' })).toBe(true)
    expect(resolveViewerIsProposer({ proposedBy }, { id: 's-bishnu', idSpace: 'staff' })).toBe(false)
  })
})
