import { useState, type ReactNode } from 'react'
import type { ApprovalInboxItemDto, FinanceApprovalItem } from '@aibrains/shared-types'
import {
  TwoPersonProposeBar,
  TwoPersonRequest,
  TwoPersonRequestBadge,
  viewerActionsFromFinanceApproval,
  viewerActionsFromInboxItem,
  type RequestStaff,
  type TwoPersonRequestAction,
  type TwoPersonRequestProps,
  type TwoPersonRequestState,
} from '@edforge/ui'

/**
 * Development fixture for the two-person request kit: one example per reviewed
 * flow, with the review's sample people and words.
 *   Finance statement (credit note waits), credit-note, refund, payment-plan;
 *   People decide-leave; Academics check-marks (change an approved mark).
 * Actions come from the API's own fields through the kit's adapters (inbox
 * approve/reject routes, finance canApprove/canDecline); the signed-in person
 * is a `viewerId`. The local state stands in for the server. Not wired into any flow.
 */

const kishor: RequestStaff = { id: 'u-kishor', firstName: 'Kishor', fullName: 'Kishor KC', role: 'Accountant' }
const gita: RequestStaff = { id: 'u-gita', firstName: 'Gita', fullName: 'Gita Adhikari', role: 'Principal' }
const asha: RequestStaff = { id: 'u-asha', firstName: 'Asha', fullName: 'Asha Thapa', role: 'TenantAdmin' }
const anjali: RequestStaff = { id: 'u-anjali', firstName: 'Anjali', fullName: 'Anjali Tamang', role: 'Teacher' }
const bishnu: RequestStaff = { id: 'u-bishnu', firstName: 'Bishnu', fullName: 'Bishnu Prasad Gautam', role: 'Principal' }
const kamala = 'u-kamala'
const ram: RequestStaff = { id: 'u-ram', firstName: 'Ram', fullName: 'Ram KC', role: 'Teacher' }

const ASKED = '2026-12-17T04:27:00Z'
const DECIDED = '2026-12-18T05:40:00Z'

const refundItem: Pick<FinanceApprovalItem, 'canApprove' | 'canDecline'> = { canApprove: true, canDecline: true }
const refundItemForKishor: Pick<FinanceApprovalItem, 'canApprove' | 'canDecline'> = { canApprove: false, canDecline: true }
const leaveItem: Pick<ApprovalInboxItemDto, 'approve' | 'reject'> = {
  approve: { method: 'PATCH', path: '/staff/leave/lv-1', body: { status: 'approved' } },
  reject: { method: 'PATCH', path: '/staff/leave/lv-1', body: { status: 'rejected' } },
}

function Flow({ title, source, children }: { title: string; source: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <div>
        <h2 className="m-0 text-base font-semibold text-text-primary">{title}</h2>
        <p className="m-0 text-sm text-text-secondary">{source}</p>
      </div>
      <div className="flex flex-wrap items-start gap-4 rounded-2xl bg-background-primary p-2 sm:gap-6 sm:p-4">{children}</div>
    </section>
  )
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex w-full max-w-md flex-col rounded-2xl bg-background-secondary p-5">
      <h3 className="m-0 mb-3 text-lg font-semibold text-text-primary">
        {title}
      </h3>
      {children}
    </div>
  )
}

function CreditNoteText() {
  return (
    <p className="m-0 mb-1 text-phone-subhead leading-5.5 text-text-primary">
      <b>NPR 350 off</b> INV-2083-0533, Poush tuition. Aditi Sharma joined in Mangsir, so the 10% sibling discount applies from Poush.
    </p>
  )
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex justify-between gap-3 border-t border-separator py-2.5 text-sm first:border-t-0">
      <span className="text-text-secondary">{label}</span>
      <span className={strong ? 'font-semibold text-text-primary' : 'text-text-primary'}>{value}</span>
    </div>
  )
}

function Leave() {
  return (
    <div>
      <p className="m-0 text-base font-semibold text-text-primary">Personal leave, 2 school days</p>
      <p className="m-0 mt-0.5 text-sm text-text-secondary">Friday 3 and Sunday 5 Poush · 18 and 20 December</p>
      <p className="m-0 mt-2.5 text-sm text-text-secondary">“My sister’s wedding in Pokhara. I travel on Friday morning.”</p>
    </div>
  )
}

function MarkChange() {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="m-0 font-semibold text-text-primary">Aayusha Shrestha</p>
          <p className="m-0 text-sm text-text-secondary">English 7 B · Grade 7 B · SR 0947</p>
        </div>
        <span className="text-phone-title3 font-semibold tabular-nums text-text-primary">
          <s className="font-normal text-text-tertiary">41</s> 46
        </span>
      </div>
      <p className="m-0 text-sm text-text-primary">“Missed question 9 in the total.” · Ram KC, 10:05 AM</p>
    </div>
  )
}

/** One request whose state a pretend server owns: actions resolve after a moment, by the person acting. */
function useServer(initial: TwoPersonRequestState, actor: RequestStaff) {
  const [request, setRequest] = useState(initial)
  const [pending, setPending] = useState<TwoPersonRequestAction | null>(null)
  const act = (action: TwoPersonRequestAction, reason?: string) => {
    setPending(action)
    setTimeout(() => {
      setPending(null)
      setRequest((r) => ({
        ...r,
        status: action === 'approve' ? 'approved' : action === 'decline' ? 'declined' : 'withdrawn',
        decidedBy: actor,
        decidedAt: new Date().toISOString(),
        reason,
        viewerActions: [],
      }))
    }, 700)
  }
  return {
    request,
    pending,
    viewerId: actor.id,
    onApprove: () => act('approve'),
    onDecline: (reason: string) => act('decline', reason),
    onWithdraw: () => act('withdraw'),
  } satisfies Partial<TwoPersonRequestProps>
}

const waiting = (proposedBy: RequestStaff, decider: RequestStaff, viewerActions: readonly TwoPersonRequestAction[]): TwoPersonRequestState => ({
  status: 'proposed',
  proposedBy,
  proposedAt: ASKED,
  decider,
  viewerActions,
})

const statementWords = { layout: 'inline', approveLabel: 'Approve NPR 350 off', declineLabel: 'Decline', declineConfirmLabel: 'Decline credit note', reasonLabel: 'Why decline it' } as const

export default function TwoPersonRequestDevPage() {
  const [sent, setSent] = useState<string[]>([])
  const send = (flow: string) => setSent((s) => [...s, flow])
  // Credit notes have no approval step in the API yet (backend #2200 decision 4); these actions stand in for it.
  const creditGita = useServer(waiting(kishor, gita, ['approve', 'decline']), gita)
  // The proposer's view, even with actions that wrongly claim approve and decline: the kit shows only Withdraw.
  const creditKishor = useServer(waiting(kishor, gita, ['approve', 'decline', 'withdraw']), kishor)
  const refundGita = useServer(waiting(kishor, gita, viewerActionsFromFinanceApproval(refundItem)), gita)
  const refundKishor = useServer(waiting(kishor, gita, [...viewerActionsFromFinanceApproval(refundItemForKishor), 'withdraw']), kishor)
  const leave = useServer(waiting(anjali, bishnu, viewerActionsFromInboxItem(leaveItem)), bishnu)
  const mark = useServer(waiting(ram, asha, ['approve', 'decline']), asha)

  return (
    <div className="m-2 flex flex-col gap-8 sm:m-5" data-testid="dev-request">
      <h1 className="m-0 text-2xl font-semibold text-text-primary">Two-person request</h1>

      <Flow title="Credit note waits" source="Finance · statement.html, state waiting">
        <Card title="A credit note waits for you">
          <TwoPersonRequest
            {...statementWords}
            {...creditGita}
            decisionSummary="Proposed by Kishor KC today at 10:12 AM. Approving takes the balance to NPR 5,950 and sends Sarita Sharma the credit note."
          >
            <CreditNoteText />
          </TwoPersonRequest>
        </Card>
        <Card title="Credit note waits for Gita Adhikari">
          <TwoPersonRequest {...statementWords} {...creditKishor} waitingSummary="You proposed it today at 10:12 AM. The balance stays NPR 6,300 until she approves.">
            <CreditNoteText />
          </TwoPersonRequest>
        </Card>
        <Card title="Credit note waits for Gita Adhikari">
          <TwoPersonRequest
            {...statementWords}
            request={waiting(kishor, gita, [])}
            viewerId={asha.id}
            waitingSummary="Proposed by Kishor KC today at 10:12 AM. Approving takes the balance to NPR 5,950 and sends Sarita Sharma the credit note."
          >
            <CreditNoteText />
          </TwoPersonRequest>
        </Card>
      </Flow>

      <Flow title="Asking for approval" source="Finance · credit-note.html, refund.html, payment-plan.html (accountant)">
        <Card title="Propose a credit note">
          <Row label="Amount" value="NPR 350" />
          <Row label="After Gita approves" value="NPR 5,950" strong />
          {sent.includes('credit') ? (
            <TwoPersonRequest {...statementWords} request={waiting(kishor, gita, [])} viewerId={kishor.id} />
          ) : (
            <TwoPersonProposeBar decider={gita} kind="gray" label="Ask Gita to approve NPR 350 off…" onPropose={() => send('credit')} />
          )}
        </Card>
        <Card title="Ask to refund">
          <Row label="Refund" value="NPR 2,000 on R-1189" />
          <Row label="Why" value="Left the bus route" />
          <TwoPersonProposeBar
            decider={gita}
            kind="gray"
            label="Ask Gita to approve NPR 2,000…"
            summary="Gita Adhikari approves before any money goes back."
            pending={sent.includes('refund')}
            onPropose={() => send('refund')}
          />
        </Card>
        <Card title="Payment plan">
          <Row label="4 parts · NPR 15,800" value="first on 5 Poush" />
          <TwoPersonProposeBar
            decider={gita}
            kind="filled"
            label="Send to Gita Adhikari to approve"
            summary={
              <>
                <b>Gita Adhikari approves plans.</b> She gets it now; the family is asked only once she agrees.
              </>
            }
            onPropose={() => send('plan')}
          />
        </Card>
      </Flow>

      <Flow title="Refund waits" source="Finance · from GET /finance/schools/{id}/approvals (canApprove, canDecline); the decision is not drawn, so it takes the statement’s words">
        <Card title="A refund waits for you">
          <TwoPersonRequest {...refundGita} layout="inline" approveLabel="Approve NPR 2,000 refund" declineLabel="Decline" declineConfirmLabel="Decline refund" reasonLabel="Why decline it">
            <p className="m-0 mb-1 text-phone-subhead leading-5.5 text-text-primary">
              <b>Refund NPR 2,000</b> on R-1189, cash to Sarita Sharma. Left the bus route; not sitting Term 2 exams.
            </p>
          </TwoPersonRequest>
        </Card>
        <Card title="Refund waits for Gita Adhikari">
          <TwoPersonRequest {...refundKishor} layout="inline" approveLabel="Approve NPR 2,000 refund" declineLabel="Decline">
            <p className="m-0 mb-1 text-phone-subhead leading-5.5 text-text-primary">
              <b>Refund NPR 2,000</b> on R-1189, cash to Sarita Sharma.
            </p>
          </TwoPersonRequest>
        </Card>
      </Flow>

      <Flow title="Leave request" source="People · decide-leave.html (principal, vice principal, save-error)">
        <Card title="Leave request">
          <TwoPersonRequest
            {...leave}
            approveLabel="Approve 2 days"
            decisionSummary={
              <>
                Approving tells Anjali and the 2 cover teachers. <b>Her 4 A timetable updates.</b>
              </>
            }
          >
            <Leave />
          </TwoPersonRequest>
        </Card>
        <Card title="Leave request">
          <TwoPersonRequest request={waiting(anjali, bishnu, [])} viewerId={kamala} approveLabel="Approve 2 days">
            <Leave />
          </TwoPersonRequest>
        </Card>
        <Card title="Leave request">
          <TwoPersonRequest
            request={waiting(anjali, bishnu, viewerActionsFromInboxItem(leaveItem))}
            viewerId={bishnu.id}
            approveLabel="Approve 2 days"
            error="Couldn’t approve just now. Nothing changed: Anjali still sees it as waiting. Try again."
          >
            <Leave />
          </TwoPersonRequest>
        </Card>
      </Flow>

      <Flow title="Change an approved mark" source="Academics · check-marks.html, state request (organization admin)">
        <Card title="Change an approved mark?">
          <TwoPersonRequest
            {...mark}
            layout="inline"
            approveLabel="Approve 46"
            approveIcon={false}
            declineLabel="Decline with a note"
            declineConfirmLabel="Decline the change"
            reasonLabel="Note to Ram KC"
            decisionSummary="Approving makes her total 46 (C) and tells Ram KC. Both marks stay in the history with your name; the result card is not yet drawn, so nothing else changes."
          >
            <MarkChange />
          </TwoPersonRequest>
        </Card>
      </Flow>

      <Flow title="Decided" source="Who asked, who decided and when; only what the server sent">
        <Card title="Approved">
          <TwoPersonRequest request={{ ...waiting(kishor, gita, []), status: 'approved', decidedBy: gita, decidedAt: DECIDED }} approveLabel="Approve NPR 350 off">
            <CreditNoteText />
          </TwoPersonRequest>
        </Card>
        <Card title="Turned down">
          <TwoPersonRequest
            request={{ ...waiting(anjali, bishnu, []), status: 'declined', decidedBy: bishnu, decidedAt: DECIDED, reason: 'Exams start on 4 Poush. Ask again for after the exams.' }}
            approveLabel="Approve 2 days"
          >
            <Leave />
          </TwoPersonRequest>
        </Card>
        <Card title="In a list, and decided with no name sent">
          <div className="flex items-center justify-between gap-3 pb-2">
            <span className="text-sm text-text-primary">Personal · Friday 10 Poush</span>
            <TwoPersonRequestBadge status="proposed" />
          </div>
          <div className="flex items-center justify-between gap-3 pb-4">
            <span className="text-sm text-text-primary">Annual · 12 to 14 Magh</span>
            <TwoPersonRequestBadge status="approved" />
          </div>
          <TwoPersonRequest request={{ ...waiting(kishor, gita, []), status: 'withdrawn', decidedAt: DECIDED }} approveLabel="Approve" />
        </Card>
      </Flow>
    </div>
  )
}
