/**
 * Golden page for the Bring in layout (rulebook 5.7): the approved Import
 * students screen, built from the import kit and the task foot. `?state=`
 * picks the design's state: upload, sheet, waiting, error, matched, default,
 * clear, plan, wrong, expired, running, stopped, done, partial, undone, loading.
 */
import { useState } from "react";
import { Upload } from "lucide-react";
import { useDockPlace } from "@edforge/config/dock-place";
import { useFormDirtyGuard } from "../../../hooks/useFormDirtyGuard";
import {
  AddOutcome,
  AddProgress,
  AddResult,
  BringDropZone,
  BringSheetPicker,
  BringWaiting,
  CheckClear,
  CheckCounts,
  CheckQuestions,
  Drawer,
  ImportCommitNote,
  ImportFileFacts,
  ImportChoices,
  ImportNotice,
  ImportNumberFormat,
  ImportTemplateNote,
  LoadingState,
  NoAccess,
  ImportStepFrame,
  MatchColumns,
  PageHead,
  RowFixDetail,
  RowFixes,
  Skeleton,
  SkeletonRows,
  TaskAction,
  TaskCommit,
  TaskPage,
  useBreakpoint,
  useHigToast,
  useMediaQuery,
  useTaskFrame,
} from "@edforge/ui";
import {
  COLUMNS,
  FILE,
  MATCH,
  OUTCOME,
  QUESTIONS,
  ROWS,
  SHEET_TABS,
} from "./import-students";

const STAGE: Record<string, string | null> = {
  upload: "bring",
  sheet: "bring",
  waiting: "bring",
  error: "bring",
  matched: "match",
  default: "check",
  clear: "check",
  plan: "check",
  wrong: "check",
  expired: "check",
  loading: "check",
  running: "add",
  stopped: "add",
  done: null,
  partial: null,
  undone: null,
};

const noop = () => undefined;

/** The task frame (title bar, no dock) while a file is being matched and checked. Bringing it and the outcome are plain pages. */
function TaskFrameOn() {
  useTaskFrame({ title: "Import students" });
  useDockPlace({ shape: "task", kind: "Student" });
  return null;
}

/** Bringing the file and the outcome: a page pushed from Students, so the dock is Back, Today and Search. */
function PlainFrameOn() {
  useDockPlace({
    shape: "record",
    kind: "Student",
    back: { label: "Students", href: "/academics/students" },
  });
  return null;
}

export default function BringInGolden() {
  const [state, setState] = useState(
    () => new URLSearchParams(window.location.search).get("state") ?? "default",
  );
  const go = (next: string) => () => {
    setState(next);
    window.history.replaceState(null, "", `?state=${next}`);
    window.scrollTo(0, 0);
  };
  const current = state in STAGE ? STAGE[state] : "check";
  const bp = useBreakpoint();
  const touch = useMediaQuery("(hover: none) and (pointer: coarse)");
  const desktop = bp === "desktop" && !touch;
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [rows, setRows] = useState(ROWS);
  const toast = useHigToast();
  const dirty = Object.keys(answers).length > 0 || rows.length < ROWS.length;
  const { guardedClose, discardSheet } = useFormDirtyGuard({
    isDirty: dirty,
    onClose: () => {
      setAnswers({});
      setRows(ROWS);
      go("upload")();
    },
  });
  const [selected, setSelected] = useState<number | null>(
    bp === "phone" ? null : ROWS[0].rowNumber,
  );
  const big = state === "big";
  const facts = big
    ? { rows: 2412, ready: 2371, fix: 14, alreadyHere: 15 }
    : {
        rows: FILE.rows,
        ready: FILE.ready,
        fix: rows.length,
        alreadyHere: FILE.alreadyHere,
      };
  const task =
    current === "match" || current === "check" || state === "no-access";

  const questions = QUESTIONS.map((q) => ({
    ...q,
    title: big
      ? String(q.title).replace(/^23 /, "61 ").replace(/^412 /, "2,412 ")
      : q.title,
    answer: answers[q.id],
  }));
  const canAdd =
    current === "match" ||
    (current === "check" &&
      state !== "wrong" &&
      state !== "loading" &&
      state !== "no-access");
  // 22:52 ruling (a): on "clear" every row is ready, so the button adds them all.
  const addCount =
    state === "plan" ? 120 : state === "clear" ? facts.rows : facts.ready;
  const addLabel =
    current === "match"
      ? "Check the rows"
      : `Add ${addCount.toLocaleString("en-US")} students`;
  const commitPress = go(current === "match" ? "default" : "running");
  const addShort =
    current === "match" ? "Check" : `Add ${addCount.toLocaleString("en-US")}`;
  const leftOut =
    current === "check" && state !== "clear" ? (big ? 14 : ROWS.length) : 0;
  const note = canAdd ? (
    <ImportCommitNote
      leftOut={leftOut}
      next={current === "match"}
      undoDays={current === "check" ? 7 : undefined}
    />
  ) : undefined;

  const leaveOut = (n: number) => {
    setRows((r) => r.filter((x) => x.rowNumber !== n));
    if (bp === "phone") setSelected(null);
  };
  // 22:52 ruling (b): a row tapped on a phone opens the iPad's panel as a sheet.
  const sheetRow =
    bp === "phone" ? rows.find((r) => r.rowNumber === selected) : undefined;
  const rowSheet = (
    <Drawer
      open={!!sheetRow}
      onClose={() => setSelected(null)}
      title={sheetRow ? (sheetRow.label ?? sheetRow.cells.name) : ""}
      description={sheetRow ? `Row ${sheetRow.rowNumber} as sent` : undefined}
      size="sm"
      presentation="auto"
      sheetHeight="auto"
    >
      {sheetRow && (
        <RowFixDetail
          bare
          row={sheetRow}
          columns={COLUMNS}
          onFix={() => setSelected(null)}
          onLeaveOut={leaveOut}
        />
      )}
    </Drawer>
  );

  const body = () => {
    switch (state) {
      case "upload":
      case "error":
        return (
          <>
            {state === "error" && (
              <ImportNotice tone="warning">
                students-2026.xls couldn&apos;t be read: it is password
                protected. Save it as .xlsx or CSV without a password and bring
                it again.
              </ImportNotice>
            )}
            <BringDropZone
              title="Bring your list"
              description="An Excel or CSV file, cells pasted from Google Sheets, or an export from your last system. One student per row. The first row can hold the column names."
              accept=".xlsx,.xls,.csv"
              onFiles={go("sheet")}
              onPaste={go("matched")}
            />
            <ImportTemplateNote
              className="-mt-1"
              lead="Not sure about the columns? "
              link={{ label: "Download the template", onSelect: noop }}
              rest=", with this year's 26 classes already in its Class column."
            />
          </>
        );
      case "sheet":
        return (
          <>
            <ImportFileFacts fileName={FILE.name} kept tabCount={3} />
            <BringSheetPicker
              question="Which tab has the students?"
              tabs={SHEET_TABS}
              onPick={go("matched")}
              allTabs={{
                label: "All tabs, one class group each",
                onSelect: go("matched"),
              }}
            />
          </>
        );
      case "waiting":
        return (
          <BringWaiting
            fileName={FILE.name}
            status="Saved on this phone · sends when online"
            note="You can leave this page. The import carries on by itself."
          />
        );
      case "matched":
        return (
          <>
            <ImportFileFacts fileName={FILE.name} kept rowCount={FILE.rows} />
            <ImportNotice tone="neutral" className="-mb-1">
              Same columns as your import of Aug 20. Nothing to do here.
            </ImportNotice>
            <MatchColumns
              columns={MATCH.map((m) => ({ ...m, onChange: noop }))}
            />
          </>
        );
      case "clear":
        return (
          <>
            <ImportFileFacts fileName={FILE.name} kept rowCount={FILE.rows} />
            <CheckClear
              title={`All ${FILE.rows} are ready`}
              detail="No questions. Into 26 classes, in the order of the sheet."
            />
          </>
        );
      case "wrong":
        return (
          <>
            <ImportFileFacts fileName={FILE.name} kept rowCount={FILE.rows} />
            <ImportNotice tone="warning" className="-mb-1">
              This looks like a staff list: it has Role, Hire date and Tax id
              columns, and no birthdays.
            </ImportNotice>
            <ImportChoices
              choices={[
                { label: "Import staff instead", onSelect: noop },
                { label: "It is students, carry on", onSelect: go("default") },
              ]}
            />
          </>
        );
      case "loading":
        return (
          <LoadingState label="Loading the check" size="page">
            <div className="flex flex-col gap-6">
              <Skeleton className="h-5 w-65" />
              <SkeletonRows rows={3} value={bp !== "phone"} />
              <SkeletonRows rows={4} value={bp !== "phone"} />
            </div>
          </LoadingState>
        );
      case "no-access":
        return (
          <NoAccess
            title="Only the principal or school admin imports students"
            who="Your school admin can import a list, or give you access."
          />
        );
      case "running":
      case "stopped":
        return (
          <AddProgress
            title={
              state === "stopped"
                ? `Adding stopped at 212 of ${FILE.ready}. Nothing was added twice.`
                : `Adding ${FILE.ready} students`
            }
            done={212}
            total={FILE.ready}
            stopped={state === "stopped"}
            resume={{ label: "Carry on from row 213", onSelect: go("running") }}
            note={
              state === "stopped"
                ? "The connection dropped. Carrying on starts from row 213."
                : `212 of ${FILE.ready} done · about 1 minute left. You can leave this page; Today says when it's done.`
            }
          />
        );
      case "done":
        return (
          <AddResult
            title={`${FILE.ready} students added`}
            body={`${FILE.alreadyHere} were already here and were skipped. ${FILE.leftOut} rows were left out; download them with a Why column, fix them, and bring them back. Undo until Thu, Feb 18.`}
            actions={[
              { label: "See the students", onSelect: noop },
              { label: "Download rows left out", onSelect: noop },
            ]}
            canUndo
            onUndo={go("undone")}
          />
        );
      case "partial":
        return (
          <AddResult
            title="390 added. 8 couldn't be saved"
            body="The server was busy for rows 401 to 408. Trying again is safe: nothing is added twice."
            actions={[
              { label: "Try those 8 again", onSelect: go("done") },
              { label: "Download them", onSelect: noop },
            ]}
          />
        );
      case "undone":
        return (
          <AddResult
            kind="undone"
            title="Removed 386 students"
            body="12 were kept because they already have attendance: Alyssa Rivera, Benjamin Bennett and 10 more in Grades 3 and 4."
            actions={[
              { label: "See the 12", onSelect: noop },
              {
                label: "Import again from the same file",
                onSelect: go("matched"),
              },
            ]}
          />
        );
      default:
        return (
          <>
            <ImportFileFacts fileName={FILE.name} kept rowCount={facts.rows} />
            {state === "plan" && (
              <ImportNotice
                tone="warning"
                action={{ label: "Choose classes", onSelect: noop }}
                className="-mb-1"
              >
                Your plan has room for 120 more students; 398 are ready. Add the
                first 120 by class order, or choose classes.
              </ImportNotice>
            )}
            {state === "expired" && (
              <ImportNotice
                tone="neutral"
                icon="waiting"
                action={{ label: "Check again", onSelect: go("default") }}
                className="-mb-1"
              >
                This check is from 32 days ago, and students may have changed
                since. Every answer and fix is kept.
              </ImportNotice>
            )}
            <CheckCounts
              ready={facts.ready}
              total={facts.rows}
              questions={QUESTIONS.length}
              rowsToFix={facts.fix}
              alreadyHere={facts.alreadyHere}
            />
            <CheckQuestions
              questions={questions}
              onAnswer={(q, o) => setAnswers((a) => ({ ...a, [q]: o }))}
            />
            <RowFixes
              rows={rows}
              total={big ? facts.fix : undefined}
              layout={desktop ? "sheet" : bp === "phone" ? "list" : "split"}
              columns={COLUMNS}
              selectedRow={selected}
              onSelectRow={setSelected}
              onFix={noop}
              onLeaveOut={leaveOut}
              onLeaveAllOut={() => {
                const kept = rows;
                setRows([]);
                toast({
                  message: `${kept.length} rows left out`,
                  onUndo: () => setRows(kept),
                });
              }}
            />
          </>
        );
    }
  };

  const outcome =
    (state === "done" || state === "partial" || state === "undone") &&
    bp !== "phone";
  return (
    <ImportNumberFormat format={(v) => v.toLocaleString("en-US")}>
      <TaskPage
        variant="bring-in"
        className={task && state !== "wrong" ? undefined : "pt-0"}
      >
        {task ? <TaskFrameOn /> : <PlainFrameOn />}
        {desktop || !task ? (
          <PageHead
            title="Import students"
            className="mt-0"
            actions={
              canAdd ? (
                <TaskAction
                  filled
                  icon={current === "check" ? Upload : undefined}
                  label={addLabel}
                  onPress={commitPress}
                />
              ) : undefined
            }
          />
        ) : null}
        {state === "loading" || state === "no-access" ? (
          body()
        ) : (
          <ImportStepFrame
            current={current}
            aside={
              outcome ? (
                <AddOutcome
                  title={
                    state === "undone" ? "Where they were" : "Where they went"
                  }
                  groups={
                    state === "undone"
                      ? OUTCOME.map((g) => ({
                          ...g,
                          sections: g.sections.map((s) => ({
                            ...s,
                            count:
                              g.id === "g3" || g.id === "g4" ? 3 : undefined,
                            note:
                              g.id === "g3" || g.id === "g4"
                                ? "kept"
                                : "Removed",
                          })),
                        }))
                      : state === "partial"
                        ? OUTCOME.map((g) =>
                            g.id === "g12"
                              ? {
                                  ...g,
                                  sections: g.sections.map((s) => ({
                                    ...s,
                                    count: (s.count ?? 0) - 8,
                                    note: "8 not saved",
                                  })),
                                }
                              : g,
                          )
                        : OUTCOME
                  }
                />
              ) : undefined
            }
            footer={desktop ? note : undefined}
          >
            {body()}
          </ImportStepFrame>
        )}
        {task && !desktop ? (
          <TaskCommit
            outcome={bp === "phone" ? undefined : note}
            wayOut={{ label: "Cancel", onPress: guardedClose }}
            commit={
              canAdd
                ? {
                    label: addLabel,
                    shortLabel: addShort,
                    onPress: commitPress,
                  }
                : undefined
            }
          />
        ) : null}
        {discardSheet}
        {rowSheet}
      </TaskPage>
    </ImportNumberFormat>
  );
}
