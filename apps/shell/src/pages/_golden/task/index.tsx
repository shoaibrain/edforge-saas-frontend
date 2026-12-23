/**
 * Task golden page (rulebook 5.4): Bill students as the approved screen
 * `finance-billing-bill-students` draws it, on the sample school, built only
 * from the Task kit and the shared parts. `?state=` picks the design's state:
 * default, loading, offline, issued.
 *
 * Waiting on other lanes, named so the gaps stay visible: the Month and Due fields (forms and page
 * states), the invoice paper (papers and files) and the issuing job sheet
 * (forms and page states, sheet kit).
 */
import { useState } from 'react'
import { AlertCircle, Clock, Percent, Users, Check, Plus, X } from 'lucide-react'
import {
  AvatarStack,
  Checkbox,
  PageHead,
  SegmentedControl,
  Skeleton,
  TaskChecks,
  TaskCommit,
  TaskFold,
  TaskHint,
  TaskLayout,
  TaskLine,
  TaskOutcome,
  TaskPreview,
  TaskStep,
  useIsPhone,
  useMediaQuery,
} from '@edforge/ui'
import { FAMILIES, FEES, OUT, REACH, STUDENTS, linesFor, money, num, total, type GoldenFee } from './bill-students'

type State = 'default' | 'loading' | 'offline' | 'issued'

function stateFromUrl(): State {
  const s = new URLSearchParams(window.location.search).get('state')
  return s === 'loading' || s === 'offline' || s === 'issued' ? s : 'default'
}

function Pill({ children, on }: { children: React.ReactNode; on?: boolean }) {
  return (
    <button
      type="button"
      className={
        on
          ? 'inline-flex h-9 items-center gap-1.5 rounded-full bg-[rgb(var(--tint-soft))] pr-3 pl-3.5 text-sm font-medium text-[rgb(var(--tint-ink))]'
          : 'inline-flex h-9 items-center gap-1.5 rounded-full bg-[rgb(var(--background-secondary))] pr-3 pl-3.5 text-sm font-medium text-[rgb(var(--text-primary))] shadow-[inset_0_0_0_1px_rgb(var(--separator))]'
      }
    >
      {children}
    </button>
  )
}

export default function TaskGolden() {
  const phone = useIsPhone()
  const touch = useMediaQuery('(hover: none) and (pointer: coarse)')
  const [state, setState] = useState<State>(stateFromUrl)
  const [fees, setFees] = useState<GoldenFee[]>(FEES)
  const [family, setFamily] = useState(0)
  const [view, setView] = useState('paper')
  const [out, setOut] = useState('now')
  const sum = total(fees)
  const f = FAMILIES[family]
  const lines = linesFor(family, fees)
  const pay = lines.reduce((a, l) => a + l.amount, 0)

  if (state === 'issued') {
    return (
      <>
        {!phone && !touch ? <PageHead back={{ label: 'Accounts', onPress: () => undefined }} title="Bill students" /> : null}
        <TaskOutcome
          title={`${num(STUDENTS)} invoices issued`}
          detail={`${money(sum)} billed to Grade 8 for February. ${num(STUDENTS - 2)} parents got a message; 2 can’t get one, so their invoices are ready to print.`}
          side={
            <TaskChecks
              title="Where they went"
              checks={[
                { id: 'sent', lead: <AvatarStack people={REACH.map((i) => ({ id: i, name: i }))} max={6} label="32 families" />, title: `${num(STUDENTS - 2)} message delivered`, detail: 'Within a minute, in the app or by email' },
                { id: 'print', lead: <AvatarStack people={['RB', 'SP'].map((i) => ({ id: i, name: i }))} max={2} label="2 families" />, title: '2 set aside to print', detail: 'Ryan Bennett’s and Summer Porter’s parents have no email and no app' },
              ]}
            />
          }
        />
        <TaskCommit finished commit={{ label: 'Done', onPress: () => setState('default') }} />
      </>
    )
  }

  if (state === 'loading') {
    return (
      <TaskLayout side={phone ? undefined : <Skeleton className="h-130 w-full rounded-[var(--radius-sm)]" />}>
        {[1, 2, 3].map((n) => (
          <div key={n} className="mb-3 space-y-2 rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] p-5">
            <Skeleton className="h-4 w-[30%]" />
            <Skeleton className="h-3 w-[80%]" />
            <Skeleton className="h-3 w-[60%]" />
          </div>
        ))}
      </TaskLayout>
    )
  }

  const offline = state === 'offline'
  const preview = (
    <TaskPreview
      label={`What ${f.guardian} receives`}
      views={
        <SegmentedControl
          aria-label="Preview"
          value={view}
          onChange={setView}
          tabs={[
            { id: 'paper', label: 'Invoice' },
            { id: 'message', label: 'Message' },
          ]}
        />
      }
      pager={{
        label: `${num(family + 1)} of ${num(STUDENTS)} · ${f.child}`,
        previousLabel: 'Previous family',
        nextLabel: 'Next family',
        onPrevious: () => setFamily((i) => (i + 3) % 4),
        onNext: () => setFamily((i) => (i + 1) % 4),
      }}
    >
      {/* The invoice paper and the message bubble come from the papers lane. */}
      <div data-golden-paper={view} className="rounded-[var(--radius-sm)] bg-[rgb(var(--background-secondary))] p-7">
        <b>{f.guardian}</b> · {f.child}, {f.grade} · To pay {money(pay)} · INV-2026-{f.invoice}
      </div>
    </TaskPreview>
  )

  const desktop = !phone && !touch
  const head = desktop ? <PageHead back={{ label: 'Accounts', onPress: () => undefined }} title="Bill students" sub="Bill a class or the whole school at once. Nothing is sent until you issue." /> : null

  return (
    <>
      {head}
      <TaskLayout
        side={
          phone ? undefined : (
            <>
              {preview}
              <TaskChecks
                title="Before it goes out"
                checks={[
                  { id: 'reach', lead: <AvatarStack people={REACH.map((i) => ({ id: i, name: i }))} max={6} label="34 families" />, title: `Reaches ${num(STUDENTS)} families`, detail: '29 get it in the app, 5 by email, as each family chose.' },
                  { id: 'boarders', lead: <Users aria-hidden="true" className="h-4.5 w-4.5" />, title: '3 boarders', detail: 'The residence fee is on their invoices.' },
                  { id: 'bus', lead: <Percent aria-hidden="true" className="h-4.5 w-4.5" />, title: '9 bus riders', detail: 'The transport fee is on their invoices.' },
                  { id: 'owe', lead: <Clock aria-hidden="true" className="h-4.5 w-4.5" />, title: '4 families still owe from before', detail: 'Their invoice shows it as an earlier balance, so the total they see is the full amount.' },
                  { id: 'twice', lead: <Check aria-hidden="true" className="h-4.5 w-4.5" />, title: 'No one is charged twice', detail: 'Checked against every other bill for February.' },
                ]}
              />
            </>
          )
        }
      >
        {offline ? (
          <p role="status" className="mb-3 flex items-start gap-2 text-sm text-[rgb(var(--text-secondary))]">
            <AlertCircle aria-hidden="true" className="mt-0.5 h-4 w-4 flex-none" />
            <span>
              <b className="text-[rgb(var(--text-primary))]">Offline.</b> Issuing needs a connection. Everything you choose is kept here as a draft.
            </span>
          </p>
        ) : null}
        <TaskStep id="s1" n={1} done title="Who" value={`${num(STUDENTS)} students`}>
          <div className="flex flex-wrap gap-2">
            <Pill on>
              Grade 8 A <X aria-hidden="true" className="h-4 w-4" />
            </Pill>
            <Pill on>
              Grade 8 B <X aria-hidden="true" className="h-4 w-4" />
            </Pill>
            <Pill>
              <Plus aria-hidden="true" className="h-4 w-4" />
              Add a class
            </Pill>
          </div>
          <TaskHint className="mt-3">{num(STUDENTS)} students · 3 boarders and 9 bus riders. Their fees are added for you.</TaskHint>
        </TaskStep>
        <TaskStep id="s2" n={2} done title="For" value="February 2027">
          {/* Month and Due: the forms lane's select and date fields. */}
          <TaskHint className="mt-2">Filled from today: this month, due on the 30th like every bill. February has no 30th, so Mar 1.</TaskHint>
        </TaskStep>
        <TaskStep id="s3" n={3} title="Fees" value="4,500 to 7,350 each">
          {fees.map((fee) => (
            <TaskLine
              key={fee.id}
              lead={
                <Checkbox
                  aria-label={fee.title}
                  checked={fee.on}
                  onChange={() => setFees((all) => all.map((x) => (x.id === fee.id ? { ...x, on: !x.on } : x)))}
                />
              }
              title={fee.title}
              detail={fee.detail}
              trailing={num(fee.amount)}
            />
          ))}
          <TaskFold>Not shown: the spring activities fee, already billed on Feb 1.</TaskFold>
        </TaskStep>
        <TaskStep id="s4" n={4} title="How it goes out">
          <div role="radiogroup" aria-labelledby="s4">
            {OUT.map((o, i) => (
              <button key={o.id} type="button" role="radio" aria-checked={out === o.id} onClick={() => setOut(o.id)} className="block w-full text-left">
                <TaskLine
                  flush={i === 0}
                  className="items-start text-sm"
                  lead={
                    <span
                      aria-hidden="true"
                      className={
                        out === o.id
                          ? 'mt-0.5 h-5 w-5 flex-none rounded-full border-6 border-[rgb(var(--tint))]'
                          : 'mt-0.5 h-5 w-5 flex-none rounded-full border-2 border-[rgb(var(--border-primary))]'
                      }
                    />
                  }
                  title={o.label}
                  detail={o.detail}
                />
              </button>
            ))}
          </div>
        </TaskStep>
        {phone ? (
          <>
            <h2 className="mx-1 mt-5.5 mb-2 text-phone-footnote font-semibold text-[rgb(var(--text-secondary))]">Preview</h2>
            {preview}
          </>
        ) : null}
      </TaskLayout>
      <TaskCommit
        outcome={
          <>
            {num(STUDENTS)} invoices · <b>{money(sum)}</b> in total{phone ? null : ' · message goes at once'}
          </>
        }
        wayOut={{ label: 'Cancel', onPress: () => undefined }}
        quiet={{ label: 'Keep as draft', shortLabel: 'Draft', onPress: () => undefined }}
        commit={{
          label: offline ? 'Issue when back online' : `Issue ${num(STUDENTS)} invoices`,
          enabled: !offline,
          onPress: () => setState('issued'),
        }}
      />
    </>
  )
}
