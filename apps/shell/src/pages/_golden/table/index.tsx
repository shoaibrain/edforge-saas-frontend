/**
 * The Table golden page: the admin's student list (modules/academics/students/list.html,
 * design 2.0.1), Alder Ridge sample school, in each of the screen's states (`?state=`:
 * empty, loading, error, offline, big, no-access, to-fix, enrollments).
 */
import { useCallback, useMemo, useState } from "react";
import { Upload, UserPlus, Users, WifiOff } from "lucide-react";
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
  useListSelection,
  useTableUrlState,
  useTableView,
  Who,
  type ListSearch,
  type RowGroup,
  type TableSheet,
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
  rowId: (s) => s.id,
  lead: {
    id: "student",
    label: "Student",
    name: (s) => s.name,
    cell: (s) => (
      <span className="flex min-w-0 items-center gap-3">
        {face(s)}
        <span className="flex min-w-0 flex-col">
          <b className="truncate font-semibold">{s.name}</b>
          <small className="truncate text-xs tabular-nums text-text-secondary">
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
    { id: "move", label: () => "Move class", run: () => undefined },
    { id: "cards", label: () => "Print ID cards", run: () => undefined },
    { id: "export", label: () => "Export", run: () => undefined },
  ],
  filters: [{ key: "grade", label: "Grade", all: "All", choices: GRADES }],
  rowTap: "record",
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
    <div className="mb-4 flex items-end gap-3">
      <div className="min-w-0 flex-1">
        <h1 className="m-0 font-[family-name:var(--font-display)] text-3xl font-bold leading-9 tracking-[-0.02em] phone:text-phone-title1 phone:leading-8.5">
          Students
        </h1>
        <p className="mb-0 mt-1 text-sm leading-5 text-text-secondary">{sub}</p>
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
          back={{ label: "Back to Today", href: "/" }}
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
              <div className="flex gap-2">
                <Button>
                  <Upload aria-hidden="true" />
                  Import a spreadsheet
                </Button>
                <Button variant="ghost">Admit one student</Button>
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
      <DataTable
        sheet={sheet}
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
    </div>
  );
}
