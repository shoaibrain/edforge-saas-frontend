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
import { useState } from "react";
import { useDockPlace } from "@edforge/config/dock-place";
import {
  Clock,
  Percent,
  Users,
  Check,
  Plus,
  Printer,
  WifiOff,
  X,
} from "lucide-react";
import {
  Checkbox,
  useTaskFrame,
  Monogram,
  initialsOf,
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
  TaskPage,
  TaskPreview,
  TaskStep,
  TaskStepSkeleton,
  TaskNote,
  useIsPhone,
  useMediaQuery,
} from "@edforge/ui";
import {
  FAMILIES,
  FEES,
  OUT,
  REACH,
  STUDENTS,
  UNREACHED,
  linesFor,
  money,
  num,
  total,
  type GoldenFee,
} from "./bill-students";

type State = "default" | "loading" | "offline" | "issued";

function stateFromUrl(): State {
  const s = new URLSearchParams(window.location.search).get("state");
  return s === "loading" || s === "offline" || s === "issued" ? s : "default";
}

function Pill({ children, on }: { children: React.ReactNode; on?: boolean }) {
  return (
    <button
      type="button"
      className={
        on
          ? "inline-flex h-9 items-center gap-1.5 rounded-full bg-[rgb(var(--tint-soft))] pr-3 pl-3.5 text-sm font-medium text-[rgb(var(--tint-ink))]"
          : "inline-flex h-9 items-center gap-1.5 rounded-full bg-[rgb(var(--background-secondary))] pr-3 pl-3.5 text-sm font-medium text-[rgb(var(--text-primary))] shadow-[inset_0_0_0_1px_rgb(var(--separator))]"
      }
    >
      {children}
    </button>
  );
}

/** The families a send reaches, as a row of faces beside the check (not a stack). */
function Faces({ names }: { names: readonly string[] }) {
  return (
    <span className="flex items-center gap-0.75">
      {names.map((n) => (
        <Monogram
          key={n}
          text={initialsOf(n)}
          className="grid h-7.5 w-7.5 place-items-center rounded-full bg-[rgb(var(--background-tertiary))] text-2xs font-semibold text-[rgb(var(--text-secondary))]"
        />
      ))}
    </span>
  );
}

export default function TaskGolden() {
  const phone = useIsPhone();
  const touch = useMediaQuery("(hover: none) and (pointer: coarse)");
  const [state, setState] = useState<State>(stateFromUrl);
  const [fees, setFees] = useState<GoldenFee[]>(FEES);
  const [family, setFamily] = useState(0);
  const [view, setView] = useState("paper");
  const [out, setOut] = useState("now");
  useTaskFrame({ title: "Bill students" });
  useDockPlace({ shape: "task", kind: "Invoice" });
  const sum = total(fees);
  const f = FAMILIES[family];
  const lines = linesFor(family, fees);
  const pay = lines.reduce((a, l) => a + l.amount, 0);

  if (state === "issued") {
    return (
      <TaskPage>
        {!phone && !touch ? (
          <PageHead
            back={{ label: "Accounts", onPress: () => undefined }}
            title="Bill students"
          />
        ) : null}
        <TaskOutcome
          title={`${num(STUDENTS)} invoices issued`}
          actions={[
            {
              label: "See the invoices",
              filled: true,
              onPress: () => undefined,
            },
            { label: "Print 2", icon: Printer, onPress: () => undefined },
            { label: "Bill another class", onPress: () => undefined },
          ]}
          detail={`${money(sum)} billed to Grade 8 for February. ${num(STUDENTS - 2)} parents got a message; 2 can’t get one, so their invoices are ready to print.`}
          side={
            <TaskChecks
              title="Where they went"
              checks={[
                {
                  id: "sent",
                  lead: <Faces names={REACH} />,
                  title: `${num(STUDENTS - 2)} message delivered`,
                  detail: "Within a minute, in the app or by email",
                },
                {
                  id: "print",
                  lead: <Faces names={UNREACHED} />,
                  title: "2 set aside to print",
                  detail:
                    "Ryan Bennett’s and Summer Porter’s parents have no email and no app",
                },
              ]}
            />
          }
        />
        <TaskCommit
          finished
          quiet={{ label: "Done", onPress: () => setState("default") }}
          commit={{ label: "See the invoices", onPress: () => undefined }}
        />
      </TaskPage>
    );
  }

  const desktop = !phone && !touch;
  const head = desktop ? (
    <PageHead
      back={{ label: "Accounts", onPress: () => undefined }}
      title="Bill students"
      sub="Bill a class or the whole school at once. Nothing is sent until you issue."
    />
  ) : null;

  if (state === "loading") {
    return (
      <TaskPage>
        {head}
        <TaskLayout
          side={
            phone ? undefined : (
              <Skeleton className="h-130 w-full rounded-[var(--radius-sm)]" />
            )
          }
        >
          {[1, 2, 3].map((n) => (
            <TaskStepSkeleton key={n} />
          ))}
        </TaskLayout>
        {desktop ? null : (
          <TaskCommit
            outcome={
              phone ? (
                <>
                  {num(STUDENTS)} invoices · <b>{money(sum)}</b> in total
                </>
              ) : undefined
            }
            wayOut={{ label: "Cancel", onPress: () => undefined }}
            quiet={
              phone
                ? {
                    label: "Keep as draft",
                    shortLabel: "Draft",
                    onPress: () => undefined,
                  }
                : undefined
            }
            commit={
              phone
                ? {
                    label: `Issue ${num(STUDENTS)} invoices`,
                    enabled: false,
                    onPress: () => undefined,
                  }
                : undefined
            }
          />
        )}
      </TaskPage>
    );
  }

  const offline = state === "offline";
  const preview = (
    <TaskPreview
      label={`What ${f.guardian} receives`}
      views={
        <SegmentedControl
          aria-label="Preview"
          value={view}
          onChange={setView}
          tabs={[
            { id: "paper", label: "Invoice" },
            { id: "message", label: "Message" },
          ]}
        />
      }
      pager={{
        label: `${num(family + 1)} of ${num(STUDENTS)} · ${f.child}`,
        previousLabel: "Previous family",
        nextLabel: "Next family",
        onPrevious: () => setFamily((i) => (i + 3) % 4),
        onNext: () => setFamily((i) => (i + 1) % 4),
      }}
    >
      {view === "message" ? (
        <div className="rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] p-5">
          <p className="mb-2.5 text-phone-footnote text-[rgb(var(--text-secondary))]">
            In {f.guardian}’s EdForge inbox
          </p>
          <p className="m-0 max-w-80 rounded-[18px_18px_18px_6px] bg-[rgb(var(--background-tertiary))] px-3.5 py-3 text-phone-subhead leading-5.5">
            Alder Ridge School: {f.child.split(" ")[0]}’s February invoice is{" "}
            {money(pay)}, due Mar 1. Pay in the app or at the office with
            INV-2026-{f.invoice}.
          </p>
          <p className="mt-2.5 mb-0 text-phone-footnote text-[rgb(var(--text-secondary))]">
            Goes to the app, or by email if the family chose that. 1 message.
          </p>
        </div>
      ) : (
        // The invoice paper comes from the papers lane; this block holds its place.
        <div
          data-golden-paper="invoice"
          className="rounded-[var(--radius-sm)] bg-[rgb(var(--background-secondary))] p-7"
        >
          <b>{f.guardian}</b> · {f.child}, {f.grade} · To pay {money(pay)} ·
          INV-2026-{f.invoice}
        </div>
      )}
    </TaskPreview>
  );

  return (
    <TaskPage>
      {head}
      {offline ? (
        <TaskNote icon={WifiOff}>
          <b>Offline.</b> Issuing needs a connection. Everything you choose is
          kept here as a draft.
        </TaskNote>
      ) : null}
      <TaskLayout
        side={
          phone ? undefined : (
            <>
              {preview}
              <TaskChecks
                title="Before it goes out"
                checks={[
                  {
                    id: "reach",
                    lead: <Faces names={REACH} />,
                    title: `Reaches ${num(STUDENTS)} families`,
                    detail:
                      "29 get it in the app, 5 by email, as each family chose.",
                  },
                  {
                    id: "boarders",
                    lead: <Users aria-hidden="true" className="h-4.5 w-4.5" />,
                    title: "3 boarders",
                    detail: "The residence fee is on their invoices.",
                  },
                  {
                    id: "bus",
                    lead: (
                      <Percent aria-hidden="true" className="h-4.5 w-4.5" />
                    ),
                    title: "9 bus riders",
                    detail: "The transport fee is on their invoices.",
                  },
                  {
                    id: "owe",
                    lead: <Clock aria-hidden="true" className="h-4.5 w-4.5" />,
                    title: "4 families still owe from before",
                    detail:
                      "Their invoice shows it as an earlier balance, so the total they see is the full amount.",
                  },
                  {
                    id: "twice",
                    lead: <Check aria-hidden="true" className="h-4.5 w-4.5" />,
                    title: "No one is charged twice",
                    detail: "Checked against every other bill for February.",
                  },
                ]}
              />
            </>
          )
        }
      >
        <TaskStep
          id="s1"
          n={1}
          done
          title="Who"
          value={`${num(STUDENTS)} students`}
        >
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
          <TaskHint className="mt-3">
            {num(STUDENTS)} students · 3 boarders and 9 bus riders. Their fees
            are added for you.
          </TaskHint>
        </TaskStep>
        <TaskStep id="s2" n={2} done title="For" value="February 2027">
          {/* Month and Due: the forms lane's select and date fields. */}
          <TaskHint className="mt-2">
            Filled from today: this month, due on the 30th like every bill.
            February has no 30th, so Mar 1.
          </TaskHint>
        </TaskStep>
        <TaskStep id="s3" n={3} title="Fees" value="4,500 to 7,350 each">
          {fees.map((fee) => (
            <TaskLine
              key={fee.id}
              lead={
                <Checkbox
                  aria-label={fee.title}
                  checked={fee.on}
                  onChange={() =>
                    setFees((all) =>
                      all.map((x) =>
                        x.id === fee.id ? { ...x, on: !x.on } : x,
                      ),
                    )
                  }
                />
              }
              title={fee.title}
              detail={fee.detail}
              trailing={num(fee.amount)}
            />
          ))}
          <TaskFold>
            Not shown: the spring activities fee, already billed on Feb 1.
          </TaskFold>
        </TaskStep>
        <TaskStep id="s4" n={4} title="How it goes out">
          <div role="radiogroup" aria-labelledby="s4">
            {OUT.map((o, i) => (
              <button
                key={o.id}
                type="button"
                role="radio"
                aria-checked={out === o.id}
                onClick={() => setOut(o.id)}
                className="block w-full text-left"
              >
                <TaskLine
                  flush={i === 0}
                  className="items-start text-sm leading-5.5 [&_small]:leading-5.5"
                  lead={
                    <span
                      aria-hidden="true"
                      className={
                        out === o.id
                          ? "mt-0.5 h-5 w-5 flex-none rounded-full border-6 border-[rgb(var(--tint))]"
                          : "mt-0.5 h-5 w-5 flex-none rounded-full border-2 border-[rgb(var(--border-primary))]"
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
            <h2 className="mx-1 mt-5.5 mb-2 text-phone-footnote font-semibold text-[rgb(var(--text-secondary))]">
              Preview
            </h2>
            {preview}
          </>
        ) : null}
      </TaskLayout>
      <TaskCommit
        outcome={
          <>
            {num(STUDENTS)} invoices · <b>{money(sum)}</b> in total
            {phone ? null : " · message goes at once"}
          </>
        }
        wayOut={{ label: "Cancel", onPress: () => undefined }}
        quiet={{
          label: "Keep as draft",
          shortLabel: "Draft",
          onPress: () => undefined,
        }}
        commit={{
          label: offline
            ? "Issue when back online"
            : `Issue ${num(STUDENTS)} invoices`,
          enabled: !offline,
          onPress: () => setState("issued"),
        }}
      />
    </TaskPage>
  );
}
