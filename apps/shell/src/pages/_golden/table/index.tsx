/**
 * The Table golden page: the admin's student list (modules/academics/students/list.html,
 * design 2.0.1), Alder Ridge sample school, in each of the screen's states (`?state=`:
 * empty, loading, error, offline, big, no-access, to-fix, enrollments).
 */
import { useCallback, useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  ArrowLeftRight,
  Download,
  MessageCircle,
  Phone,
  Printer,
  Upload,
  UserPlus,
  Users,
  WifiOff,
} from "lucide-react";
import {
  Avatar,
  Button,
  DataTable,
  EmptyListShape,
  EmptyState,
  ErrorState,
  InlineAlert,
  ListState,
  NoAccess,
  QuickLookCard,
  SideAction,
  StatusWord,
  TableBeside,
  useListSelection,
  useTableUrlState,
  useTableView,
  Who,
  type ListSearch,
  type RowGroup,
  type TableSheet,
  useIsPhone,
} from "@edforge/ui";
import { BIG_ROWS, DEFAULT_ROWS, type StudentTuple } from "./students";

interface Student {
  id: string;
  name: string;
  sid: string;
  grade: number;
  sec: string;
  parent: string;
  phone4?: string;
  att?: number;
  note: "" | "Needs review" | "Left" | `Joined ${string}` | `Added ${string}`;
  /** One of a To fix pair: the phone says the ID, and the record just added says Check. */
  pair?: "kept" | "added";
}

const toStudent = ([
  name,
  sid,
  grade,
  sec,
  parent,
  phone4,
  att,
  note,
]: StudentTuple): Student => ({
  id: sid,
  name,
  sid,
  grade,
  sec,
  parent,
  phone4,
  att,
  note: note as Student["note"],
});

const DEFAULT = DEFAULT_ROWS.map(toStudent);
const BIG = BIG_ROWS.map(toStudent);

/** The three pairs the locked "To fix" state draws, each an existing record and the one just added. */
const TO_FIX: { label: string; pair: [Student, Student] }[] = [
  {
    label: "Same name, birthday and parent",
    pair: [
      {
        id: "2022-0449",
        name: "Penelope Cooper",
        sid: "2022-0449",
        grade: 8,
        sec: "B",
        parent: "Brenda Cooper",
        att: 96,
        note: "",
        pair: "kept",
      },
      {
        id: "2027-0031",
        name: "Penelope Cooper",
        sid: "2027-0031",
        grade: 8,
        sec: "B",
        parent: "Brenda Cooper",
        note: "Added Feb 3 by the student import",
        pair: "added",
      },
    ],
  },
  {
    label: "Same name and birthday, another class",
    pair: [
      {
        id: "2026-0597",
        name: "Nina Turner",
        sid: "2026-0597",
        grade: 10,
        sec: "B",
        parent: "Patrick Turner",
        att: 96,
        note: "",
        pair: "kept",
      },
      {
        id: "2027-0034",
        name: "Nina Turner",
        sid: "2027-0034",
        grade: 10,
        sec: "C",
        parent: "Patrick Turner",
        note: "Added Feb 3 by the student import",
        pair: "added",
      },
    ],
  },
  {
    label: "Same birthday and parent, name spelled another way",
    pair: [
      {
        id: "2026-1892",
        name: "Leo O’Brien",
        sid: "2026-1892",
        grade: 6,
        sec: "B",
        parent: "Nicole O’Brien",
        att: 96,
        note: "",
        pair: "kept",
      },
      {
        id: "2027-0040",
        name: "Leo Obrien",
        sid: "2027-0040",
        grade: 6,
        sec: "B",
        parent: "Nicole O’Brien",
        note: "Added Feb 8 at admission",
        pair: "added",
      },
    ],
  },
];

const COUNTS = { "": 438, review: 4, new: 62, left: 3, dup: 3, absent: 6 };
const BIG_COUNTS = {
  "": 2412,
  review: 4,
  new: 341,
  left: 3,
  dup: 3,
  absent: 31,
};

const warn = (words: string) => (
  <span className="text-state-warning-fg">{words}</span>
);
const attendance = (s: Student) =>
  s.att === undefined ? (
    <span className="text-text-tertiary">None yet</span>
  ) : s.att < 80 ? (
    warn(`${s.att}% low`)
  ) : (
    `${s.att}%`
  );
const subLine = (s: Student, withId: boolean) => {
  const note = s.note === "Needs review" ? warn(s.note) : s.note;
  if (!withId) return note || undefined;
  return (
    <>
      ID {s.sid}
      {note && <> · {note}</>}
    </>
  );
};
const face = (s: Student) => <Avatar name={s.name} size="md" />;

const Heading = ({ children }: { children: string }) => (
  <h3 className="m-0 text-phone-footnote font-semibold leading-4.5 text-text-secondary">
    {children}
  </h3>
);

/** The quick look the locked list opens beside the grid (list.js `quick`). */
function StudentLook({ s, onClose }: { s: Student; onClose: () => void }) {
  return (
    <QuickLookCard
      recordId={s.id}
      face={face(s)}
      title={s.name}
      sub={`Grade ${s.grade} ${s.sec} · ID ${s.sid}`}
      onClose={onClose}
      record={{ label: "Open record", href: "#" }}
    >
      <div className="flex flex-col gap-4">
        {(s.note === "Needs review" || s.note === "Left") && (
          <div>
            <StatusWord
              tone={s.note === "Left" ? "neutral" : "warning"}
              label={s.note}
            />
            {s.note === "Needs review" && (
              <p className="mb-0 mt-1.5 text-phone-footnote leading-4.5 text-text-secondary">
                Date of birth is missing. It goes on the report card.
              </p>
            )}
          </div>
        )}
        <p className="m-0 text-sm leading-5.5 tabular-nums text-text-secondary">
          <b className="font-semibold text-text-primary">{s.att ?? 0}%</b>{" "}
          present this term · GPA{" "}
          <b className="font-semibold text-text-primary">3.45</b> fall term
        </p>
        <div className="flex flex-col gap-1">
          <Heading>Parent</Heading>
          <div className="flex items-center gap-2">
            <span className="min-w-0 flex-1 text-phone-footnote leading-4.5">
              <b className="font-semibold text-text-primary">{s.parent}</b>
              <br />
              <span className="text-text-secondary">
                Mother · prefers Spanish
              </span>
            </span>
            <SideAction tone="job" icon={<Phone aria-hidden="true" />}>
              Call
            </SideAction>
            <SideAction tone="job" icon={<MessageCircle aria-hidden="true" />}>
              Message
            </SideAction>
          </div>
        </div>
        <div className="flex flex-col gap-1 text-phone-footnote leading-4.5 text-text-primary">
          <Heading>Recent</Heading>
          <p className="m-0">
            Absent Feb 8, sick. Parent told the homeroom teacher.
          </p>
          <p className="m-0">Unit test 2 Science: 8 of 10</p>
        </div>
      </div>
    </QuickLookCard>
  );
}

/** A possible duplicate opens as the pair side by side; only what differs carries ink. */
function PairLook({ s, onClose }: { s: Student; onClose: () => void }) {
  const found = TO_FIX.find((g) => g.pair.some((x) => x.id === s.id))!;
  const [kept, added] = found.pair;
  const facts: [string, string, string][] = [
    ["Name", kept.name, added.name],
    ["Student ID", `ID ${kept.sid}`, `ID ${added.sid}`],
    [
      "Class",
      `Grade ${kept.grade} ${kept.sec}`,
      `Grade ${added.grade} ${added.sec}`,
    ],
    ["Born", "May 14, 2013", "May 14, 2013"],
    ["Parent", kept.parent, added.parent],
    ["Attendance and scores", "Since Aug 24", "None"],
  ];
  return (
    <QuickLookCard
      recordId={found.label}
      title="Is this the same student?"
      onClose={onClose}
      actions={
        <>
          <SideAction tone="gray">Merge into ID {kept.sid}</SideAction>
          <SideAction>Not the same student</SideAction>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="-mt-2 mb-0 text-phone-footnote leading-4.5 text-text-secondary">
          {found.label}. {added.note}.
        </p>
        <div className="flex flex-col text-phone-footnote leading-4.5">
          <div className="flex gap-2">
            <span className="w-24 flex-none" />
            <span className="flex-1 font-semibold text-text-secondary">
              Kept record
            </span>
            <span className="flex-1 font-semibold text-text-secondary">
              New record
            </span>
          </div>
          {facts.map(([term, a, b]) => (
            <div
              key={term}
              className="flex min-h-11 items-center gap-2 border-t-[0.5px] border-solid border-separator"
            >
              <span className="w-24 flex-none text-text-secondary">{term}</span>
              <span className="min-w-0 flex-1">{a}</span>
              <span
                className={
                  a === b
                    ? "min-w-0 flex-1"
                    : "min-w-0 flex-1 font-semibold text-state-warning-fg"
                }
              >
                {b}
              </span>
            </div>
          ))}
        </div>
        <p className="m-0 text-phone-footnote leading-4.5 text-text-secondary">
          Merging keeps ID {kept.sid} and moves anything on the new record into
          it. It can be undone for 30 days.
        </p>
      </div>
    </QuickLookCard>
  );
}

const GRADES = [6, 7, 8, 9, 10, 11].map((g) => ({
  value: String(g),
  label: `Grade ${g}`,
}));

const sheet: TableSheet<Student> = {
  id: "academics.students.admin",
  job: {
    brings: "Who is enrolled",
    decides: "Whose record needs a look",
    next: "Open the record",
  },
  label: "Students",
  noun: "students",
  picked: (n) =>
    `${n.toLocaleString("en-US")} ${n === 1 ? "student" : "students"} selected`,
  rowId: (s) => s.id,
  lead: {
    id: "student",
    label: "Student",
    name: (s) => s.name,
    cell: (s) => (
      <span className="flex min-w-0 items-center gap-3">
        {face(s)}
        <span className="flex min-w-0 flex-col">
          <b className="truncate font-medium">{s.name}</b>
          <small className="truncate text-phone-footnote leading-5 tabular-nums text-text-secondary">
            {subLine(s, true)}
          </small>
        </span>
      </span>
    ),
  },
  columns: [
    { id: "class", label: "Class", cell: (s) => `${s.grade} ${s.sec}` },
    {
      id: "parent",
      label: "Parent",
      quiet: true,
      besideHidden: true,
      cell: (s) => (
        <>
          {s.parent}
          {s.phone4 && (
            <span className="tabular-nums"> · (970) •••-{s.phone4}</span>
          )}
        </>
      ),
    },
    {
      id: "attendance",
      label: "Attendance",
      cell: (s) => <span className="tabular-nums">{attendance(s)}</span>,
    },
  ],
  phone: {
    face,
    title: (s) => s.name,
    sub: (s) =>
      s.pair
        ? `Grade ${s.grade} ${s.sec} · ID ${s.sid}`
        : `Grade ${s.grade} ${s.sec}${s.note === "Needs review" ? " · Needs review" : s.note === "Left" ? " · Left" : ""}`,
    value: (s) =>
      s.pair === "added" ? (
        <span className="text-text-secondary">Check</span>
      ) : s.pair ? undefined : (
        attendance(s)
      ),
  },
  card: {
    who: (s) => <Who face={face(s)} name={s.name} sub={`ID ${s.sid}`} />,
    foot: (s) => (
      <>
        <span className="text-text-secondary">
          Grade {s.grade} {s.sec}
        </span>
        <span className="tabular-nums">{attendance(s)}</span>
      </>
    ),
  },
  search: { placeholder: "Name, ID or parent" },
  presets: {
    key: "status",
    all: "All",
    choices: [
      { value: "review", label: "Needs review" },
      { value: "new", label: "New" },
      { value: "left", label: "Left" },
      { value: "dup", label: "To fix" },
    ],
    alert: { value: "absent", label: "Absent 5+ days" },
  },
  bulk: [
    {
      id: "move",
      label: () => "Move class",
      icon: <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />,
      run: () => undefined,
    },
    {
      id: "cards",
      label: () => "Print ID cards",
      icon: <Printer className="h-4 w-4" aria-hidden="true" />,
      run: () => undefined,
    },
    {
      id: "export",
      label: () => "Export",
      icon: <Download className="h-4 w-4" aria-hidden="true" />,
      run: () => undefined,
    },
  ],
  filters: [{ key: "grade", label: "Grade", all: "All", choices: GRADES }],
  rowTap: "quick",
};

function matches(
  s: Student,
  preset: string | undefined,
  grade: string | undefined,
  q: string | undefined,
) {
  if (
    q &&
    !`${s.name} ${s.sid} ${s.parent}`.toLowerCase().includes(q.toLowerCase())
  )
    return false;
  if (grade && String(s.grade) !== grade) return false;
  if (preset === "review") return s.note === "Needs review";
  if (preset === "left") return s.note === "Left";
  if (preset === "new") return s.note.startsWith("Joined");
  if (preset === "absent") return (s.att ?? 100) < 80;
  return true;
}

type State =
  | "default"
  | "empty"
  | "loading"
  | "error"
  | "offline"
  | "big"
  | "no-access"
  | "to-fix"
  | "enrollments";

const readState = (): State =>
  (new URLSearchParams(window.location.search).get("state") as State | null) ??
  "default";

function Head({ sub, actions }: { sub: string; actions: boolean }) {
  return (
    <div className="mb-0 flex items-end gap-3 pb-5 pt-2 phone:pb-4 phone:pt-0">
      <div className="min-w-0 flex-1">
        <h1 className="m-0 text-3xl font-[650] leading-9 tracking-[-0.005em] touch:text-2xl touch:leading-7.5 phone:h-13 phone:pt-2 phone:text-3xl! phone:leading-9!">
          Students
        </h1>
        <p className="mb-0 mt-1 text-sm leading-5 text-text-secondary phone:mt-1.5 phone:text-phone-subhead phone:leading-5.5">
          {sub}
        </p>
      </div>
      {actions && (
        <div className="flex flex-none gap-2 touch:hidden">
          <Button variant="secondary">
            <Upload aria-hidden="true" />
            Import students
          </Button>
          <Button>
            <UserPlus aria-hidden="true" />
            Admit a student
          </Button>
        </div>
      )}
    </div>
  );
}

export default function TableGolden() {
  const [state] = useState(readState);
  const isPhone = useIsPhone();
  const goTo = useNavigate();
  const initial =
    state === "to-fix"
      ? { status: "dup" }
      : state === "enrollments"
        ? { status: "new" }
        : {};
  const [search, setSearch] = useState<Record<string, unknown>>(initial);
  const navigate = useCallback((next: ListSearch) => {
    setSearch((prev) => {
      const merged: Record<string, unknown> = { ...prev, ...next };
      for (const k of Object.keys(merged))
        if (merged[k] === undefined) delete merged[k];
      return merged;
    });
  }, []);
  const url = useTableUrlState(search, navigate, sheet);
  const big = state === "big";
  const total = big ? 2412 : 438;
  const all = big ? BIG : DEFAULT;
  const grade = url.filter("grade");
  const { rows, groups } = useMemo(() => {
    if (url.preset === "dup") {
      const g: RowGroup[] = [];
      const r: Student[] = [];
      for (const { label, pair } of TO_FIX) {
        g.push({ at: r.length, label });
        r.push(...pair);
      }
      return { rows: r, groups: g };
    }
    return {
      rows: all.filter((s) => matches(s, url.preset, grade, url.query.q)),
      groups: undefined,
    };
  }, [all, url.preset, grade, url.query.q]);
  const [view, setView] = useTableView(sheet.id);
  const [openId, setOpenId] = useState<string>();
  const looked = openId ? rows.find((r) => r.id === openId) : undefined;
  const selection = useListSelection({ pageIds: rows.map((r) => r.id), total });
  const wrap = "px-8 pb-12 touch:px-6 phone:px-4!";
  const termLine = `${total.toLocaleString("en-US")} students · Winter term`;

  if (state === "no-access") {
    return (
      <div className={wrap}>
        <Head sub={termLine} actions={false} />
        <NoAccess
          title="Students is for school staff"
          who="Your child's record is on Today. The school office can help with anything else."
          back={{ label: "Back to Today", href: "/home" }}
          level={2}
        />
      </div>
    );
  }
  if (state === "empty") {
    return (
      <div className={wrap}>
        <Head sub="Winter term" actions={false} />
        <EmptyListShape columns={["Student", "Class", "Attendance", "Parent"]}>
          <EmptyState
            size="inline"
            icon={<Users aria-hidden="true" />}
            title="No students yet"
            description="Bring in last year's list from a spreadsheet, or admit students one at a time. Classes are ready for them."
            action={
              <div className="flex justify-center gap-2">
                <Button className="flex-none whitespace-nowrap">
                  <Upload aria-hidden="true" />
                  Import a spreadsheet
                </Button>
                <Button variant="ghost" className="flex-none whitespace-nowrap">
                  Admit one student
                </Button>
              </div>
            }
          />
        </EmptyListShape>
      </div>
    );
  }
  if (state === "loading") {
    return (
      <div className={wrap}>
        <Head sub={termLine} actions={false} />
        <ListState state="loading" list="students" page />
      </div>
    );
  }
  if (state === "error") {
    return (
      <div className={wrap}>
        <Head sub={termLine} actions={false} />
        <ErrorState
          size="card"
          title="Students couldn't load"
          description="The school's server didn't answer. Nothing you entered was lost. Check the connection, then try again."
          onRetry={() => undefined}
        />
      </div>
    );
  }

  return (
    <div className={wrap}>
      <Head sub={termLine} actions />
      {state === "offline" && (
        <InlineAlert className="mb-4" icon={<WifiOff aria-hidden="true" />}>
          You're offline. Showing what was saved at 10:12&nbsp;AM. Changes you
          make now will send when you're back.
        </InlineAlert>
      )}
      <TableBeside
        kind="quick"
        side={
          looked ? (
            looked.pair ? (
              <PairLook s={looked} onClose={() => setOpenId(undefined)} />
            ) : (
              <StudentLook s={looked} onClose={() => setOpenId(undefined)} />
            )
          ) : null
        }
      >
        <DataTable
          sheet={sheet}
          openId={openId}
          onOpen={(r) => {
            // On phone the row is a link to the record, as in the frame.
            if (isPhone && r)
              void goTo({
                to: "/dev/golden/$name",
                params: { name: "record" },
              });
            else setOpenId(r?.id);
          }}
          rows={rows}
          groups={groups}
          view={view}
          onView={setView}
          url={url}
          counts={big ? BIG_COUNTS : COUNTS}
          total={total}
          selection={selection}
          searchDebounceMs={0}
        />
      </TableBeside>
    </div>
  );
}
