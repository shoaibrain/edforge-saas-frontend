import { useState, type ReactNode } from 'react'
import {
  TwoPersonProposeBar,
  TwoPersonRequest,
  TwoPersonRequestBadge,
  type TwoPersonRequestAction,
  type TwoPersonRequestState,
} from '@edforge/ui'

/**
 * Development fixture for the two-person request kit, with the review's
 * sample people (finance/accounts/credit-note, people/leave/decide-leave).
 * The local state below stands in for the server: it is the server that
 * says what each viewer may do. Not wired into any Finance or People flow.
 */

const kishor = { firstName: 'Kishor', fullName: 'Kishor KC' }
const gita = { firstName: 'Gita', fullName: 'Gita Adhikari' }
const anjali = { firstName: 'Anjali', fullName: 'Anjali Tamang' }
const bishnu = { firstName: 'Bishnu', fullName: 'Bishnu Prasad Gautam' }

const ASKED = '2026-12-17T04:15:00Z'
const DECIDED = '2026-12-18T05:40:00Z'

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex w-full max-w-sm flex-col gap-4 rounded-2xl bg-background-secondary p-5">
      <h2 className="m-0 text-base font-semibold text-text-primary">{title}</h2>
      {children}
    </section>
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

function CreditNote() {
  return (
    <div>
      <p className="m-0 text-sm text-text-secondary">Aarav Sharma · Grade 6 B</p>
      <p className="m-0 mt-1 text-base font-semibold text-text-primary">Sibling discount on INV-2083-0533</p>
      <div className="mt-2">
        <Row label="Amount" value="NPR 350" />
        <Row label="Balance now" value="NPR 6,300" />
        <Row label="After Gita approves" value="NPR 5,950" strong />
      </div>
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

/** One request whose state a pretend server owns: actions resolve after a moment. */
function useServer(initial: TwoPersonRequestState, viewerIsProposer: boolean) {
  const [request, setRequest] = useState(initial)
  const [pending, setPending] = useState<TwoPersonRequestAction | null>(null)
  const act = (action: TwoPersonRequestAction, reason?: string) => {
    setPending(action)
    setTimeout(() => {
      setPending(null)
      setRequest((r) => ({
        ...r,
        status: action === 'approve' ? 'approved' : action === 'decline' ? 'declined' : 'withdrawn',
        decidedBy: viewerIsProposer ? r.proposedBy : r.decider,
        decidedAt: new Date().toISOString(),
        reason,
        viewerActions: [],
      }))
    }, 700)
  }
  return {
    request,
    pending,
    onApprove: () => act('approve'),
    onDecline: (reason: string) => act('decline', reason),
    onWithdraw: () => act('withdraw'),
  }
}

export default function TwoPersonRequestDevPage() {
  const [sent, setSent] = useState(false)
  const creditNote = useServer(
    { status: 'proposed', proposedBy: kishor, proposedAt: ASKED, decider: gita, viewerActions: ['approve', 'decline'] },
    false,
  )
  const waiting = useServer(
    { status: 'proposed', proposedBy: kishor, proposedAt: ASKED, decider: gita, viewerActions: ['withdraw'] },
    true,
  )
  const leave = useServer(
    { status: 'proposed', proposedBy: anjali, proposedAt: ASKED, decider: bishnu, viewerActions: ['approve', 'decline'] },
    false,
  )

  return (
    <div className="m-5 flex flex-col gap-6" data-testid="dev-request">
      <div className="flex flex-wrap items-start gap-6">
        <Panel title="Propose a credit note">
          <CreditNote />
          {sent ? (
            <TwoPersonRequest request={{ status: 'proposed', proposedBy: kishor, proposedAt: ASKED, decider: gita, viewerActions: [] }} approveLabel="Approve NPR 350 off" />
          ) : (
            <TwoPersonProposeBar decider={gita} label="Ask Gita to approve NPR 350 off…" onPropose={() => setSent(true)} />
          )}
        </Panel>
        <Panel title="Credit note, as Gita sees it">
          <TwoPersonRequest
            request={creditNote.request}
            pending={creditNote.pending}
            approveLabel="Approve NPR 350 off"
            decisionSummary="Sarita Sharma gets credit note CN-0019 in the app."
            onApprove={creditNote.onApprove}
            onDecline={creditNote.onDecline}
          >
            <CreditNote />
          </TwoPersonRequest>
        </Panel>
        <Panel title="Refund, as Kishor sees it">
          <TwoPersonRequest request={waiting.request} pending={waiting.pending} approveLabel="Approve NPR 2,000 refund" onWithdraw={waiting.onWithdraw}>
            <div>
              <p className="m-0 text-base font-semibold text-text-primary">Refund NPR 2,000 on R-1189</p>
              <p className="m-0 mt-0.5 text-sm text-text-secondary">Cash, to Sarita Sharma</p>
            </div>
          </TwoPersonRequest>
        </Panel>
      </div>
      <div className="flex flex-wrap items-start gap-6">
        <Panel title="Leave request">
          <TwoPersonRequest
            request={leave.request}
            pending={leave.pending}
            approveLabel="Approve 2 days"
            decisionSummary={
              <>
                Approving tells Anjali and the 2 cover teachers. <b>Her 4 A timetable updates.</b>
              </>
            }
            onApprove={leave.onApprove}
            onDecline={leave.onDecline}
          >
            <Leave />
          </TwoPersonRequest>
        </Panel>
        <Panel title="Leave request, read only">
          <TwoPersonRequest request={{ status: 'proposed', proposedBy: anjali, proposedAt: ASKED, decider: bishnu, viewerActions: [] }} approveLabel="Approve 2 days">
            <Leave />
          </TwoPersonRequest>
        </Panel>
        <Panel title="Couldn’t approve">
          <TwoPersonRequest
            request={{ status: 'proposed', proposedBy: anjali, proposedAt: ASKED, decider: bishnu, viewerActions: ['approve', 'decline'] }}
            approveLabel="Approve 2 days"
            error="Couldn’t approve just now. Nothing changed: Anjali still sees it as waiting. Try again."
          >
            <Leave />
          </TwoPersonRequest>
        </Panel>
      </div>
      <div className="flex flex-wrap items-start gap-6">
        <Panel title="Approved">
          <TwoPersonRequest request={{ status: 'approved', proposedBy: kishor, proposedAt: ASKED, decider: gita, decidedBy: gita, decidedAt: DECIDED, viewerActions: [] }} approveLabel="Approve">
            <CreditNote />
          </TwoPersonRequest>
        </Panel>
        <Panel title="Turned down">
          <TwoPersonRequest
            request={{ status: 'declined', proposedBy: anjali, proposedAt: ASKED, decider: bishnu, decidedBy: bishnu, decidedAt: DECIDED, reason: 'Exams start on 4 Poush. Ask again for after the exams.', viewerActions: [] }}
            approveLabel="Approve"
          >
            <Leave />
          </TwoPersonRequest>
        </Panel>
        <Panel title="Withdrawn, in a list">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm text-text-primary">Personal · Friday 10 Poush</span>
            <TwoPersonRequestBadge status="proposed" />
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm text-text-primary">Annual · 12 to 14 Magh</span>
            <TwoPersonRequestBadge status="approved" />
          </div>
          <TwoPersonRequest request={{ status: 'withdrawn', proposedBy: kishor, proposedAt: ASKED, decider: gita, decidedBy: kishor, decidedAt: DECIDED, viewerActions: [] }} approveLabel="Approve" />
        </Panel>
      </div>
    </div>
  )
}
