/**
 * Ledger golden page (rulebook 5.8): Enter scores as the approved screen
 * `academics-classes-marks` draws it, on the sample school, built from the
 * Ledger kit, the Task kit's head and foot and the shared page states.
 * `?state=` picks the design's state, `?persona=` admin (default), teacher,
 * vice-principal or principal.
 *
 * It behaves as the design does: Enter and the arrows move through a part,
 * "ab" marks a student absent, an impossible score stops on its box, a score
 * far under last term asks "7 or 70?", ⋯ sets absent, leave, exempt or
 * withheld and opens the score's history, and on a phone the exam number on
 * the cover finds the answer book.
 */
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { useDockPlace } from "@edforge/config/dock-place";
import {
  Camera,
  Check,
  CircleCheck,
  Eye,
  History,
  Lock,
  Printer,
  WifiOff,
  CalendarCheck,
} from "lucide-react";
import {
  AnswerBook,
  Avatar,
  AnswerBookField,
  AnswerBookReadOnly,
  BookList,
  ChoiceMenu,
  Drawer,
  EmptyListShape,
  EmptyState,
  ErrorState,
  ExamNumberField,
  LedgerBanner,
  LedgerCard,
  LedgerFresh,
  LedgerGrid,
  LedgerHint,
  LedgerLayout,
  LedgerLook,
  LedgerMoreCell,
  LedgerPartCell,
  LedgerResult,
  LedgerRow,
  LedgerSay,
  LedgerShape,
  LedgerStrip,
  LedgerStudent,
  LedgerTotalCell,
  LedgerWhoLine,
  NoAccess,
  OfflineBanner,
  PageHead,
  PaperStages,
  ReasonChip,
  SayButton,
  ScoreHistory,
  ScoreInput,
  ScoreValue,
  Segmented,
  Skeleton,
  SkeletonRows,
  TaskCommit,
  TaskPage,
  Textarea,
  useHigToast,
  useIsPhone,
  useMediaQuery,
  useTaskFrame,
  type ChoiceMenuItem,
} from "@edforge/ui";
import {
  EXAM,
  HEAD,
  KIND,
  PAPER,
  STUDENTS,
  figures,
  gp,
  letter,
  partsFor,
  startSheet,
  teacher,
  typedToFor,
  type Part,
  type Persona,
  type Reason,
  type Score,
  type Sheet,
  type State,
} from "./model";

const STATES: readonly State[] = [
  "default",
  "check",
  "absent",
  "history",
  "offline",
  "conflict",
  "done",
  "submitted",
  "locked",
  "reexam",
  "unit",
  "empty",
  "loading",
  "error",
  "no-access",
  "bring",
];
const PERSONAS: readonly Persona[] = [
  "admin",
  "teacher",
  "vice-principal",
  "principal",
];

function fromUrl<T extends string>(key: string, all: readonly T[], d: T): T {
  if (typeof window === "undefined") return d;
  const v = new URLSearchParams(window.location.search).get(key) as T | null;
  return v && all.includes(v) ? v : d;
}

const TOUCH = "(hover: none) and (pointer: coarse)";
const fmt = (m: Score | undefined) =>
  m === "" || m == null ? "" : String(m);

type Menu =
  | { kind: "reason"; row: number; anchor: HTMLElement }
  | { kind: "bring"; anchor: HTMLElement };

export default function EnterScoresGolden() {
  const [st, setSt] = useState<State>(() =>
    fromUrl("state", STATES, "default"),
  );
  const per = fromUrl("persona", PERSONAS, "admin");
  const phone = useIsPhone();
  const touch = useMediaQuery(TOUCH);
  const dev: "phone" | "ipad" | "desktop" = phone
    ? "phone"
    : touch
      ? "ipad"
      : "desktop";
  const unit = st === "unit";
  const reexam = st === "reexam";
  const parts = useMemo(() => partsFor(unit), [unit]);
  const { LAST } = useMemo(() => figures(unit), [unit]);
  const [sheet, setSheet] = useState<Sheet>(() => startSheet(st, parts, unit));
  const [fresh, setFresh] = useState(-1);
  const [menu, setMenu] = useState<Menu | null>(null);
  const [drawer, setDrawer] = useState<"history" | "ask" | null>(null);
  const [historyRow, setHistoryRow] = useState(6);
  const [view, setView] = useState("books");
  const [saved, setSaved] = useState<"at" | "saving" | "now">("at");
  const toast = useHigToast();
  const focusNext = useRef<string | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useTaskFrame({
    title: reexam ? "Science retest" : PAPER,
  });
  useDockPlace({ shape: "task", kind: "StudentAssessment" });

  const { V, K, kept, conflictRow } = sheet;
  const ME_T = per === "teacher";
  const ME_VP = per === "vice-principal";
  const ME_P = per === "principal";
  const ME_A = per === "admin";
  const canEdit = (p: Part) => {
    if (st === "submitted" || st === "locked" || st === "history") return false;
    if (ME_P) return false;
    if (ME_T) return p.by === "me";
    return true;
  };
  const readOnlyAll = !parts.some(canEdit);
  const ORDER = reexam ? [17] : STUDENTS.map((_, i) => i);
  const nameOf = (i: number) => STUDENTS[i].name;
  const first = (i: number) => nameOf(i).split(" ")[0];
  const theory = parts[0];
  const partBad = (i: number, p: Part) => {
    const v = V[i][p.code];
    if (v === "" || v == null) return false;
    const n = Number(v);
    return isNaN(n) || n < 0 || n > p.full || (n * 2) % 1 !== 0;
  };
  const suspicious = (i: number) => {
    const v = V[i].theory;
    return (
      v !== "" &&
      v != null &&
      !kept[i] &&
      Number(v) * 3 < LAST[i] &&
      LAST[i] >= 30 &&
      !unit
    );
  };
  const isIn = (i: number) =>
    !!K[i] || parts.every((p) => V[i][p.code] !== "" && !partBad(i, p));
  const counts = () => {
    let n = 0,
      mine = 0,
      mineIn = 0;
    for (const i of ORDER) {
      if (isIn(i)) n++;
      for (const p of parts)
        if (canEdit(p) || (readOnlyAll && p.by === "me")) {
          mine++;
          if (K[i] || V[i][p.code] !== "") mineIn++;
        }
    }
    return { n, all: ORDER.length, mine, mineIn };
  };
  const total = (i: number) => {
    if (K[i]) return null;
    let t = 0;
    for (const p of parts) {
      const v = V[i][p.code];
      if (v === "" || v == null || isNaN(Number(v))) return null;
      t += Number(v);
    }
    return t;
  };
  const FULL = parts.reduce((a, p) => a + p.full, 0);

  const result = (i: number): ReactNode => {
    if (K[i]) return null;
    const t = total(i);
    if (t == null || parts.some((p) => partBad(i, p))) return <LedgerResult />;
    const under = parts.filter((p) => Number(V[i][p.code]) < p.pass);
    const g = under.length ? "F" : letter((t / FULL) * 100);
    return (
      <LedgerResult
        value={`${t} · ${g}`}
        fail={g === "F"}
        line={
          under.length
            ? `${under[0].en} under ${Math.round((under[0].pass / under[0].full) * 100)}%`
            : `GP ${gp(g)}`
        }
      />
    );
  };

  const markSaved = () => {
    setSaved("saving");
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => setSaved("now"), 600);
  };
  useEffect(() => () => clearTimeout(saveTimer.current), []);

  const setScore = (i: number, code: Part["code"], v: Score) =>
    setSheet((s) => ({ ...s, V: { ...s.V, [i]: { ...s.V[i], [code]: v } } }));

  const fix = (i: number, code: Part["code"], v: number) => {
    setSheet((s) => ({
      ...s,
      V: { ...s.V, [i]: { ...s.V[i], [code]: v } },
      conflictRow: i === s.conflictRow ? -1 : s.conflictRow,
    }));
    setFresh(i);
    markSaved();
    focusNext.current = `[data-i="${i}"][data-p="${code}"]`;
  };
  const keep = (i: number) => {
    setSheet((s) => ({ ...s, kept: { ...s.kept, [i]: true } }));
    toast({ message: "Kept. Add a word for the checker if you like." });
  };
  const setReason = (i: number, r: Reason | "") => {
    setSheet((s) => {
      const K2 = { ...s.K };
      if (r) K2[i] = r;
      else delete K2[i];
      return { ...s, K: K2 };
    });
    toast({ message: `${nameOf(i)}: ${r ? KIND[r][0] : "has a score"}` });
  };

  /** Reads what was typed: "ab" is absent; a number replaces the score. Returns the sheet it leaves. */
  const commit = (el: HTMLInputElement): boolean => {
    const i = Number(el.dataset.i);
    const code = el.dataset.p as Part["code"];
    const raw = el.value.trim().toLowerCase();
    if (raw === "ab" || raw === "a") {
      setSheet((s) => ({
        ...s,
        K: { ...s.K, [i]: "absent" },
        V: { ...s.V, [i]: { ...s.V[i], [code]: "" } },
      }));
      setFresh(-1);
      return false;
    }
    const v: Score = raw === "" ? "" : isNaN(Number(raw)) ? raw : Number(raw);
    const p = parts.find((x) => x.code === code)!;
    const bad =
      v !== "" &&
      (isNaN(Number(v)) ||
        Number(v) < 0 ||
        Number(v) > p.full ||
        (Number(v) * 2) % 1 !== 0);
    if (bad) focusNext.current = `[data-i="${i}"][data-p="${code}"]`;
    if (V[i][code] === v) return bad;
    setScore(i, code, v);
    if (kept[i] && code === "theory")
      setSheet((s) => {
        const k = { ...s.kept };
        delete k[i];
        return { ...s, kept: k };
      });
    setFresh(bad ? -1 : i);
    markSaved();
    return bad;
  };

  useEffect(() => {
    if (!focusNext.current) return;
    const el = document.querySelector<HTMLInputElement>(focusNext.current);
    focusNext.current = null;
    if (el) {
      el.focus({ preventScroll: true });
      el.select();
    }
  });

  const move = (el: HTMLInputElement, dir: number) => {
    const cells = Array.from(
      document.querySelectorAll<HTMLInputElement>(
        `input[data-ledger-cell][data-p="${el.dataset.p}"]`,
      ),
    );
    const n = cells[cells.indexOf(el) + dir];
    if (!n) return;
    n.focus();
    n.select();
    const r = n.getBoundingClientRect();
    if (r.bottom > window.innerHeight - 120 || r.top < 90)
      n.scrollIntoView({ block: "center", behavior: "smooth" });
  };

  const onCellKey = (e: KeyboardEvent<HTMLInputElement>) => {
    const el = e.currentTarget;
    if (e.key === "Enter" || e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const bad = commit(el);
      if (bad) {
        el.select();
        return;
      }
      if (el.dataset.book !== undefined) {
        next();
        return;
      }
      move(el, e.key === "ArrowUp" || e.shiftKey ? -1 : 1);
    } else if ((e.shiftKey && e.key === "F10") || e.key === "ContextMenu") {
      e.preventDefault();
      setMenu({ kind: "reason", row: Number(el.dataset.i), anchor: el });
    }
  };

  const cellProps = (i: number, p: Part, book?: boolean) => ({
    "data-i": String(i),
    "data-p": p.code,
    "data-ledger-cell": book ? undefined : "",
    "data-book": book ? "" : undefined,
    defaultValue: fmt(V[i][p.code]),
    key: `${i}-${p.code}-${fmt(V[i][p.code])}-${K[i] ?? ""}`,
    onKeyDown: onCellKey,
    onBlur: (e: React.FocusEvent<HTMLInputElement>) => {
      if (document.body.contains(e.currentTarget)) commit(e.currentTarget);
    },
    onContextMenu: (e: React.MouseEvent<HTMLInputElement>) => {
      e.preventDefault();
      setMenu({ kind: "reason", row: i, anchor: e.currentTarget });
    },
  });

  const tone = (i: number, p: Part) =>
    partBad(i, p) && fresh !== i
      ? ("bad" as const)
      : p.code === "theory" && suspicious(i)
        ? ("ask" as const)
        : undefined;

  const say = (i: number): ReactNode => {
    if (i === conflictRow)
      return (
        <LedgerSay tone="warn">
          Ryan Doyle saved 22 in Practical at 10:39 while you had 20 open.{" "}
          <SayButton kind="gray" onPress={() => fix(i, "practical", 22)}>
            Keep 22
          </SayButton>
          <SayButton kind="plain" onPress={() => fix(i, "practical", 20)}>
            Use 20
          </SayButton>
        </LedgerSay>
      );
    if (K[i]) return <LedgerSay tone="neutral">{KIND[K[i]][1]}</LedgerSay>;
    if (reexam && i === 17 && V[i].theory === "")
      return (
        <LedgerSay tone="neutral">
          Missed the first sitting on medical leave · practical was sat on its
          own day
        </LedgerSay>
      );
    const bad = parts.filter((p) => partBad(i, p));
    if (bad.length)
      return (
        <>
          {bad.map((p) => (
            <LedgerSay key={p.code} tone="danger">
              {Number(V[i][p.code]) > p.full
                ? `${p.en} is out of ${p.full}. Check the answer book.`
                : "Use whole or half points, like 27.5."}
            </LedgerSay>
          ))}
        </>
      );
    if (suspicious(i)) {
      const v = Number(V[i].theory);
      const ten = v * 10;
      return (
        <LedgerSay tone="warn">
          {`${first(i)} had ${LAST[i]} last term. ${v} or ${ten}?`}
          {ten <= theory.full ? (
            <>
              {" "}
              <SayButton kind="gray" onPress={() => fix(i, "theory", ten)}>
                {`Make it ${ten}`}
              </SayButton>
            </>
          ) : null}
          <SayButton kind="plain" onPress={() => keep(i)}>
            {`${v} is right`}
          </SayButton>
        </LedgerSay>
      );
    }
    if (kept[i] && st !== "default")
      return (
        <LedgerSay tone="neutral">
          Kept 7: "She left most of the paper blank."
        </LedgerSay>
      );
    return null;
  };

  const openReason = (i: number) => (anchor: HTMLElement) =>
    setMenu({ kind: "reason", row: i, anchor });

  const cell = (i: number, p: Part): ReactNode => {
    if (K[i])
      return p === parts[0] ? (
        <ReasonChip
          label={KIND[K[i]][0]}
          ariaLabel={`${KIND[K[i]][0]}, ${nameOf(i)}. Change`}
          onPress={openReason(i)}
        />
      ) : null;
    if (!canEdit(p)) return <ScoreValue value={fmt(V[i][p.code])} />;
    return (
      <ScoreInput
        {...cellProps(i, p)}
        tone={tone(i, p)}
        aria-label={`${p.en} for ${nameOf(i)}, out of ${p.full}`}
      />
    );
  };

  const stage = st === "submitted" ? 1 : st === "locked" || st === "history" ? 2 : 0;
  const c = counts();

  const submit = (): { label: string; on: boolean; plain?: boolean; why?: string } | null => {
    if (st === "submitted") return { label: "Sent for checking", on: false };
    if (st === "locked" || st === "history")
      return { label: "Ask to change a score", on: true, plain: true };
    if (readOnlyAll) return null;
    const left = c.mine - c.mineIn;
    const bad = ORDER.some(
      (i) => parts.some((p) => partBad(i, p)) || suspicious(i) || i === conflictRow,
    );
    const label = `Send ${c.mine} ${c.mine === 1 ? "score" : "scores"} to ${HEAD}`;
    if (left > 0) return { label, on: false, why: `${left} still to enter` };
    if (bad) return { label, on: false, why: "Answer the scores worth a look first" };
    return { label, on: true };
  };

  const off = st === "offline";
  const where = dev === "desktop" ? "computer" : dev === "ipad" ? "iPad" : "phone";
  const freshLine = (): ReactNode => {
    if (off)
      return (
        <LedgerFresh live icon={<WifiOff aria-hidden="true" />}>
          {`4 scores saved on this ${where} · they send when you're online`}
        </LedgerFresh>
      );
    if (st === "empty") return null;
    if (st === "submitted")
      return <LedgerFresh>Sent Feb 9, 3:12 PM · read-only while it's checked</LedgerFresh>;
    if (st === "locked" || st === "history")
      return (
        <LedgerFresh icon={<Lock aria-hidden="true" />}>
          {" "}
          Checked by Daniel Okafor · Feb 9
        </LedgerFresh>
      );
    return (
      <LedgerFresh live icon={saved === "saving" ? null : <Check aria-hidden="true" />}>
        {saved === "at" ? "Saved 10:42 AM" : saved === "saving" ? "Saving…" : "Saved just now"}
      </LedgerFresh>
    );
  };
  const bring =
    readOnlyAll || st === "empty" || st === "submitted" || st === "locked" || st === "history"
      ? undefined
      : {
          label: "Bring scores in",
          onPress: (anchor: HTMLElement) => setMenu({ kind: "bring", anchor }),
        };

  const strip = (
    <>
      {dev !== "phone" ? (
        <PaperStages
          label="Stage"
          current={stage}
          steps={["Scoring", "Sent for checking", "Checked", "Locked"]}
        />
      ) : null}
      <LedgerStrip
        facts={
          reexam
            ? "Retest sitting · Feb 1 · only students who missed the paper"
            : parts.map((p) => `${p.en} out of ${p.full}, passing ${p.pass}`).join(" · ")
        }
        fresh={freshLine()}
        bring={bring}
      />
      {ME_P && st !== "submitted" ? (
        <LedgerBanner icon={<Eye aria-hidden="true" />}>
          You're reading. Claire Greene and Ryan Doyle enter these scores; Daniel
          Okafor checks them.
        </LedgerBanner>
      ) : null}
      {st === "submitted" ? (
        <LedgerBanner icon={<CircleCheck aria-hidden="true" />}>
          Sent to Daniel Okafor on Feb 9 at 3:12 PM. He checks it before it's
          locked; if something is off he sends it back with a note.
        </LedgerBanner>
      ) : null}
      {reexam ? (
        <LedgerBanner icon={<History aria-hidden="true" />}>
          The retest score replaces "On leave" on the report card. The first
          sitting stays in the history.
        </LedgerBanner>
      ) : null}
    </>
  );

  const goTo = (i: number) => {
    const r = document.querySelector<HTMLElement>(`tr[data-row="${i}"]`);
    if (r) {
      r.scrollIntoView({ block: "center", behavior: "smooth" });
      r.querySelector<HTMLElement>("input,button")?.focus({ preventScroll: true });
    } else setCur(i);
  };

  const shape = () => {
    const dots = ORDER.flatMap((i) => {
      if (K[i]) return [];
      const v = V[i][theory.code];
      if (v === "" || v == null || isNaN(Number(v)) || Number(v) > theory.full) return [];
      return [{ key: String(i), value: Number(v), low: Number(v) < theory.pass, fresh: i === fresh, title: `${nameOf(i)} ${v}` }];
    });
    const mids = dots.map((d) => d.value).sort((a, b) => a - b);
    const med = mids.length ? mids[Math.floor(mids.length / 2)] : 0;
    const lastMed = unit ? 16 : 60;
    const under = mids.filter((v) => v < theory.pass).length;
    return (
      <LedgerShape
        dots={dots}
        outOf={theory.full}
        pass={theory.pass}
        passLabel={`Passing ${theory.pass}`}
        last={lastMed}
        lastLabel="Last term's middle score"
        label={`${mids.length} ${theory.en === "Score" ? "" : `${theory.en} `}scores, middle ${med}, ${under} under the passing score`}
        caption={
          mids.length
            ? `Middle score ${med}, last term ${lastMed}. ${under ? `${under} under the passing score.` : "Nobody under the passing score."}`
            : "Each score drops in here as you type it."
        }
      />
    );
  };
  const shapeCard = reexam ? null : (
    <LedgerCard title={`${theory.en} so far`}>{shape()}</LedgerCard>
  );

  const looks = () => {
    const out: [number, string][] = [];
    for (const i of ORDER) {
      if (i === conflictRow) out.push([i, "Practical changed by Ryan while you typed"]);
      else if (parts.some((p) => partBad(i, p)))
        out.push([i, "A score above what the part is out of"]);
      else if (suspicious(i)) out.push([i, `${V[i].theory} in Theory, ${LAST[i]} last term`]);
    }
    if (K[5] === "absent" && ORDER.includes(5)) out.push([5, "Absent at the sitting, no leave note yet"]);
    if (K[17] === "leave" && !reexam) out.push([17, "Retest on Feb 12; the score lands here"]);
    if (!out.length) return null;
    return (
      <LedgerCard title="Worth a look">
        {out.map(([i, line]) => (
          <LedgerLook key={i} name={nameOf(i)} line={line} onPress={() => goTo(i)} />
        ))}
      </LedgerCard>
    );
  };

  const whoLine = (
    <LedgerCard title="Who enters what">
      {parts.map((p) => {
        const n = ORDER.filter((i) => K[i] || V[i][p.code] !== "").length;
        return (
          <LedgerWhoLine
            key={p.code}
            part={`${p.en} · ${p.by === "me" && ME_T ? "you" : teacher(p.by)}`}
            count={`${n} of ${ORDER.length}`}
          />
        );
      })}
      {ME_A ? (
        <p className="m-0 mt-2 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">
          You're typing for the teachers who score. Each score records you and them.
        </p>
      ) : null}
    </LedgerCard>
  );

  const sb = submit();
  const sendBlock = sb ? (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        aria-disabled={sb.on ? undefined : true}
        onClick={() => {
          if (!sb.on) return;
          if (st === "locked" || st === "history") setDrawer("ask");
        }}
        className={
          sb.plain
            ? "ef-press inline-flex min-h-10 w-full cursor-pointer items-center justify-center rounded-[var(--radius-md)] border-0 bg-transparent px-4 text-sm font-semibold text-[rgb(var(--tint))]"
            : "ef-press inline-flex min-h-10 w-full cursor-pointer items-center justify-center rounded-[var(--radius-md)] border-0 bg-[rgb(var(--tint))] px-4 text-sm font-semibold text-[rgb(var(--on-tint))] aria-disabled:cursor-not-allowed aria-disabled:opacity-45"
        }
      >
        {sb.label}
      </button>
      {sb.why ? (
        <span className="text-center text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">
          {sb.why}
        </span>
      ) : null}
      {ME_VP && st !== "locked" ? (
        <a
          href="#"
          className="ef-press inline-flex min-h-10 items-center justify-center rounded-[var(--radius-md)] px-4 text-sm font-semibold text-[rgb(var(--tint))] no-underline"
        >
          Open the checking view
        </a>
      ) : null}
    </div>
  ) : null;

  const grid = (
    <>
      <LedgerGrid
        studentLabel="Student"
        parts={parts.map((p) => ({
          id: p.code,
          label: p.en,
          outOf: p.full,
          by: !canEdit(p) && p.by !== "me" ? teacher(p.by).split(" ")[0] : undefined,
        }))}
        total={{ label: "Total", outOf: FULL }}
        moreLabel={readOnlyAll ? undefined : "More"}
      >
        {ORDER.map((i) => (
          <LedgerRow key={i} rowId={String(i)} current={i === typedToFor(st) && st === "default"}>
            <LedgerStudent
              name={nameOf(i)}
              line={`Exam no. ${STUDENTS[i].sym} · ID ${STUDENTS[i].sr}`}
              say={say(i)}
            />
            {parts.map((p) => (
              <LedgerPartCell key={p.code}>{cell(i, p)}</LedgerPartCell>
            ))}
            <LedgerTotalCell>{result(i)}</LedgerTotalCell>
            {readOnlyAll ? null : (
              <LedgerMoreCell
                label={`Absent, leave or more for ${nameOf(i)}`}
                onPress={openReason(i)}
              />
            )}
          </LedgerRow>
        ))}
      </LedgerGrid>
      {reexam ? null : (
        <LedgerHint>
          {readOnlyAll
            ? ""
            : "Enter moves down · Tab moves across · type ab for absent · ⋯ at the end of a row for absent or leave"}
        </LedgerHint>
      )}
    </>
  );

  /* phone: the answer book */
  const initialCur = () => {
    if (st === "check") return 10;
    if (st === "empty") return ORDER[0];
    if (reexam) return 17;
    return ORDER.find((i) => !isIn(i)) ?? ORDER[0];
  };
  const [cur, setCur] = useState(initialCur);
  const next = () => {
    if (parts.some((p) => partBad(cur, p))) return;
    const k = ORDER.indexOf(cur);
    const n = ORDER.slice(k + 1).find((i) => !isIn(i));
    setCur(n ?? ORDER[(k + 1) % ORDER.length]);
    setFresh(-1);
    focusNext.current = "input[data-book]";
  };
  const findBook = (raw: string, el: HTMLInputElement) => {
    const v = raw.trim();
    if (v.length < 3) return;
    const hit = ORDER.find(
      (i) =>
        STUDENTS[i].sym.slice(-v.length) === v.padStart(Math.min(v.length, 4), "0") ||
        STUDENTS[i].sym === v.padStart(4, "0"),
    );
    if (hit == null) return;
    setCur(hit);
    setFresh(-1);
    el.value = "";
    focusNext.current = "input[data-book]";
  };
  const bookValue = (i: number) =>
    K[i]
      ? KIND[K[i]][0]
      : parts.map((p) => (V[i][p.code] === "" ? "–" : fmt(V[i][p.code]))).join(" + ");
  const bookRow = (i: number) => ({
    id: String(i),
    name: nameOf(i),
    line: `Exam no. ${STUDENTS[i].sym}`,
    value: bookValue(i),
  });

  const phoneBody = () => {
    const seg = (
      <Segmented
        className="mb-3.5"
        aria-label="Show"
        value={view}
        onChange={setView}
        options={[
          { value: "books", label: "Answer books" },
          { value: "list", label: "Class list" },
        ]}
      />
    );
    if (view === "list")
      return (
        <>
          {seg}
          <BookList rows={ORDER.map(bookRow)} onOpen={(id) => { setCur(Number(id)); setView("books"); }} />
        </>
      );
    const i = cur;
    const recent = ORDER.filter((x) => isIn(x) && x !== cur).slice(-3).reverse();
    return (
      <>
        {seg}
        {readOnlyAll ? null : (
          <ExamNumberField
            placeholder="Exam no. on the cover"
            label="Exam number on the answer book"
            onInput={(v) => {
              const el = document.activeElement as HTMLInputElement;
              findBook(v, el);
            }}
          />
        )}
        <AnswerBook
          name={nameOf(i)}
          line={`Exam no. ${STUDENTS[i].sym} · ID ${STUDENTS[i].sr}`}
          say={say(i)}
          result={result(i)}
          reason={readOnlyAll || K[i] ? undefined : { label: "Absent…", onPress: openReason(i) }}
          next={{ label: "Next", onPress: next }}
        >
          {K[i] ? (
            <div className="my-3.5">
              <ReasonChip label={KIND[K[i]][0]} ariaLabel={`${KIND[K[i]][0]}, ${nameOf(i)}. Change`} onPress={openReason(i)} />
            </div>
          ) : (
            parts.map((p) =>
              canEdit(p) ? (
                <AnswerBookField key={p.code} label={`${p.en} out of ${p.full}`}>
                  <ScoreInput big {...cellProps(i, p, true)} tone={partBad(i, p) ? "bad" : undefined} aria-label={`${p.en} for ${nameOf(i)}`} />
                </AnswerBookField>
              ) : (
                <AnswerBookReadOnly
                  key={p.code}
                  label={`${p.en} /${p.full} · ${teacher(p.by)}`}
                  value={V[i][p.code] === "" ? "–" : fmt(V[i][p.code])}
                />
              ),
            )
          )}
        </AnswerBook>
        <h2 className="mx-1 mt-5 mb-1 font-display text-lg leading-6.5 font-semibold [font-variation-settings:'wdth'_88]">
          Just entered
        </h2>
        <BookList rows={recent.map(bookRow)} onOpen={(id) => { setCur(Number(id)); setView("books"); }} />
        <p className="m-0 px-1 py-3 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">
          {`${c.n} of ${c.all} answer books in`}
        </p>
      </>
    );
  };

  /* the states the design opens with a menu or a sheet */
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    if (st === "check" && dev !== "phone")
      document.querySelector('tr[data-row="10"]')?.scrollIntoView({ block: "center" });
    if (st === "absent") {
      const k = document.querySelector<HTMLElement>('tr[data-row="5"] [aria-haspopup="menu"]');
      document.querySelector('tr[data-row="10"]')?.scrollIntoView({ block: "center" });
      if (k) setMenu({ kind: "reason", row: 5, anchor: k });
    }
    if (st === "history") {
      setHistoryRow(6);
      setDrawer("history");
    }
    if (st === "locked") setDrawer("ask");
    if (st === "bring") {
      const b = document.getElementById("ledger-bring");
      if (b) setMenu({ kind: "bring", anchor: b });
    }
    if (st === "default") {
      const f =
        document.querySelector<HTMLInputElement>("tr[data-current] input") ??
        (dev === "phone" ? document.querySelector<HTMLInputElement>("input[data-book]") : null);
      f?.focus({ preventScroll: true });
    }
  }, [st, dev]);

  const reasonItems = (): ChoiceMenuItem[] => {
    const items: ChoiceMenuItem[] = [
      { id: "", label: "Has a score", line: "Type the score from the answer book" },
      { id: "absent", label: KIND.absent[0], line: "Missed the paper. F on the report card unless a retest replaces it." },
      { id: "leave", label: KIND.leave[0], line: "Missed it with leave. A retest is set; nothing shows on the report card until then." },
      { id: "exempt", label: KIND.exempt[0], line: "Doesn't take this paper. Left off the report card." },
    ];
    if (!ME_T)
      items.push({ id: "withheld", label: KIND.withheld[0], line: "Hold the result with a reason. Only the principal can release it." });
    items.push({ id: "history", label: "History of this score", line: "Who typed it, when, and every change", divider: true, action: true });
    return items;
  };
  const closeMenu = useCallback(() => setMenu(null), []);

  const menuEl = menu ? (
    menu.kind === "reason" ? (
      <ChoiceMenu
        anchor={menu.anchor}
        label={nameOf(menu.row)}
        items={reasonItems()}
        checked={K[menu.row] ?? ""}
        onClose={closeMenu}
        onChoose={(id) => {
          const row = menu.row;
          setMenu(null);
          if (id === "history") {
            setHistoryRow(row);
            setDrawer("history");
            return;
          }
          setReason(row, id as Reason | "");
        }}
      />
    ) : (
      <ChoiceMenu
        anchor={menu.anchor}
        label="Bring scores in"
        onClose={closeMenu}
        onChoose={() => setMenu(null)}
        items={[
          { id: "photo", label: "From a photo of the score sheet", line: "Snap the sheet you wrote while scoring. You check every score it reads." },
          { id: "sheet", label: "From a spreadsheet", line: "Excel or Google Sheets. Start from this class's sheet so names already match." },
          { id: "dl", label: "Download this class's sheet", line: "Names, exam numbers and a column per part, ready to fill" },
          { id: "print", label: "Print a blank score sheet", line: "The paper form teachers fill by hand as they score" },
        ]}
      />
    )
  ) : null;

  const hRow = historyRow;
  const historyEntries =
    hRow === 6
      ? [
          { key: "3", value: <><s>48</s> 58</>, what: "Daniel Okafor approved Claire Greene's change · \"Missed page 6 in the total\"", when: "Today, 9:15 AM · after checking" },
          { key: "2", value: "48", what: "Sent for checking with the paper", when: "Feb 9, 3:12 PM" },
          { key: "1", value: "48", what: "Read from Claire Greene's photo of the score sheet, checked by her", when: "Feb 8, 8:05 PM · on her phone" },
        ]
      : [{ key: "1", value: fmt(V[hRow].theory || figures(unit).T[hRow]), what: "Typed by Claire Greene", when: "Feb 8, 10:41 AM · on a computer" }];

  const drawers = (
    <>
      <Drawer
        open={drawer === "history"}
        onClose={() => setDrawer(null)}
        title={nameOf(hRow)}
        description="Theory · history"
        size="sm"
        className="max-w-100"
        presentation="auto"
        sheetHeight="auto"
      >
        <ScoreHistory entries={historyEntries} />
        <p className="mt-3 mb-0 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">
          Nothing here can be deleted. Every change keeps who, when, from where and why.
        </p>
      </Drawer>
      <Drawer
        open={drawer === "ask"}
        onClose={() => setDrawer(null)}
        title="Ask to change a score"
        size="sm"
        className="max-w-100"
        presentation="auto"
        sheetHeight="auto"
      >
        <AskChange />
        <button
          type="button"
          className="ef-press inline-flex min-h-10 w-full cursor-pointer items-center justify-center rounded-[var(--radius-md)] border-0 bg-[rgb(var(--tint))] px-4 text-sm font-semibold text-[rgb(var(--on-tint))]"
        >
          Send to Daniel Okafor
        </button>
      </Drawer>
    </>
  );

  const head =
    dev === "desktop" ? (
      <PageHead
        title={(reexam ? "Retest · " : "") + PAPER}
        sub={`${EXAM} · scores close today at 4:00 PM`}
      />
    ) : (
      <p className="m-0 mb-4 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">
        {(dev === "phone" ? `${PAPER} · ` : "") + `${EXAM} · scores close today at 4:00 PM`}
      </p>
    );

  const frame = (body: ReactNode, foot?: ReactNode) => (
    <TaskPage className={dev === "ipad" ? "pt-2" : undefined}>
      <div className={dev === "ipad" ? "mx-auto max-w-225" : undefined}>
        {head}
        {body}
      </div>
      {foot}
      {menuEl}
      {drawers}
    </TaskPage>
  );

  const cancel = { label: "Cancel", onPress: () => undefined };

  if (st === "loading")
    return frame(
      <div role="status" aria-label="Loading">
        <Skeleton className="mb-2.5 h-2.5 w-3/5 rounded-full" />
        <div className="h-5" />
        <SkeletonRows rows={9} className="rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))]" />
      </div>,
    );
  if (st === "error")
    return frame(
      <ErrorState
        title="The score ledger couldn't open"
        description="The school's server didn't answer. Nothing you entered was lost. Check the connection, then try again."
        onRetry={() => setSt("default")}
        size="card"
      />,
    );
  if (st === "no-access")
    return frame(
      <NoAccess
        title="Scores are entered by the teachers who score the paper"
        who="Results reach you on the report card once the school publishes them."
        back={{ label: "Back to Today", href: "/today" }}
      />,
    );

  const touchFoot = (() => {
    if (dev === "desktop") return null;
    if (st === "empty") return <TaskCommit wayOut={cancel} />;
    if (!sb) return <TaskCommit wayOut={cancel} outcome={`${c.n} of ${c.all} in · reading`} />;
    if (st === "locked" || st === "history")
      return (
        <TaskCommit
          wayOut={cancel}
          outcome="Locked Feb 9"
          quiet={{ label: sb.label, onPress: () => setDrawer("ask") }}
        />
      );
    if (st === "submitted") return <TaskCommit wayOut={cancel} outcome={sb.label} />;
    return (
      <TaskCommit
        wayOut={cancel}
        outcome={`${c.n} of ${c.all} answer books in`}
        commit={{ label: "Send", onPress: () => undefined, enabled: sb.on }}
      />
    );
  })();

  const offline = off ? <OfflineBanner offline message="You're offline. Showing what was saved at 10:12 AM. Changes you make now will send when you're back." className="mb-3.5" /> : null;

  if (st === "empty")
    return frame(
      <>
        {strip}
        <EmptyListShape
          columns={["Student", ...parts.map((p) => `${p.en} /${p.full}`), "Total"]}
          leads={[0, 1, 2, 3].map(nameOf)}
        >
          <EmptyState
            size="inline"
            icon={<CalendarCheck aria-hidden="true" />}
            title="No scores entered yet"
            description="Science · 10 A was sat on Thursday, Jan 28. Scores close today at 4:00 PM. You can print a blank score sheet and fill it as you score."
            action={
              <button
                type="button"
                className="ef-press inline-flex h-10 cursor-pointer items-center gap-2 rounded-[var(--radius-md)] border-0 bg-transparent px-4 text-sm font-semibold text-[rgb(var(--tint))]"
              >
                <Printer aria-hidden="true" className="h-4.5 w-4.5" strokeWidth={1.75} />
                Print a blank score sheet
              </button>
            }
          />
        </EmptyListShape>
      </>,
      touchFoot,
    );

  if (dev === "phone") return frame(<>{offline}{strip}{phoneBody()}</>, touchFoot);
  if (dev === "ipad")
    return frame(
      <>
        {offline}
        {strip}
        {shapeCard ? <div className="mb-4">{shapeCard}</div> : null}
        <div className="mb-4">{looks()}</div>
        {grid}
      </>,
      touchFoot,
    );
  return frame(
    <>
      {offline}
      {strip}
      <LedgerLayout
        grid={grid}
        rail={
          <>
            {shapeCard}
            <div>{looks()}</div>
            {whoLine}
            {sendBlock}
          </>
        }
      />
    </>,
  );
}

function AskChange() {
  return (
    <>
      <p className="mt-0 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">
        The paper is checked and locked. Daniel Okafor sees your reason and
        approves or declines; both scores stay in the history.
      </p>
      <div className="flex items-center gap-3 rounded-[var(--radius-lg)] bg-[rgb(var(--background-primary))] p-4">
        <Avatar name="Alice Hamilton" decorative size="md" />
        <span className="flex flex-1 flex-col">
          <b>Alice Hamilton</b>
          <span className="text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">
            Theory · now 48
          </span>
        </span>
        <ScoreInput defaultValue="58" aria-label="New theory score" />
      </div>
      <label className="my-3.5 flex flex-col gap-1.5">
        <span className="text-phone-footnote font-semibold text-[rgb(var(--text-secondary))]">Why</span>
        <Textarea
          rows={3}
          defaultValue="Missed page 6 in the total."
          />
      </label>
      <div className="my-3.5 flex flex-col gap-1.5">
        <span className="text-phone-footnote font-semibold text-[rgb(var(--text-secondary))]">
          Photo of the answer book page (helps him decide)
        </span>
        <button
          type="button"
          className="ef-press inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-md)] border-0 bg-[rgb(var(--background-tertiary))] px-4 text-sm font-semibold text-[rgb(var(--text-primary))]"
        >
          <Camera aria-hidden="true" className="h-4.5 w-4.5" strokeWidth={1.75} />
          Add a photo
        </button>
      </div>
    </>
  );
}

