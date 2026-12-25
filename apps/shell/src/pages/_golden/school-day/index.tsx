/**
 * Golden page for the Settings layout (rulebook 5.14): the approved School day
 * screen, built from the settings kit, the forms kit's save bar and the page
 * states. `?state=` picks the design's state (default, changed, saved,
 * loading, error, offline, read-only, apply), `?size=` the school count (one,
 * few, many) and `?persona=` the reader (admin, principal: read-only, D-19).
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ChevronLeft,
  ClipboardCheck,
  Clock,
  Moon,
  Sun,
  Sunrise,
  Timer,
  UserCheck,
  Utensils,
} from "lucide-react";
import { useDockPlace } from "@edforge/config/dock-place";
import {
  Checkbox,
  Drawer,
  ErrorState,
  OfflineBanner,
  PageHead,
  ReadOnlyLine,
  SaveBar,
  SaveBarRoom,
  SettingValue,
  SettingsPage,
  SettingsRule,
  SettingsRules,
  SettingsScope,
  SettingsSection,
  SettingsSkeleton,
  cn,
  focusRingInset,
  useBreakpoint,
  useHigToast,
  useMediaQuery,
} from "@edforge/ui";

const STATES = [
  "default",
  "changed",
  "saved",
  "loading",
  "error",
  "offline",
  "read-only",
  "apply",
] as const;
type State = (typeof STATES)[number];

const SCHOOLS = { one: 1, few: 3, many: 300 } as const;
type Size = keyof typeof SCHOOLS;

const SUMMARY = "A student is late after 9:45 AM";
const DETAIL = "Teachers see it from tomorrow morning";
const CHANGE_ID = "school-day-change";

interface Target {
  name: string;
  line: string;
  schools: number;
  checked: boolean;
}

const TARGETS: Record<"few" | "many", Target[]> = {
  few: [
    {
      name: "Alder Ridge School",
      line: "This school · changed here",
      schools: 1,
      checked: true,
    },
    {
      name: "Quarry Hill School",
      line: "Uses the organization’s time, 9:40 AM",
      schools: 1,
      checked: false,
    },
    {
      name: "Fenwick Prep",
      line: "Changed it to 9:35 AM itself · left as it is",
      schools: 1,
      checked: false,
    },
  ],
  many: [
    {
      name: "Alder Ridge School",
      line: "This school · changed here",
      schools: 1,
      checked: true,
    },
    {
      name: "Schools that use the organization’s time",
      line: "212 schools · they keep 9:40 AM unless you include them",
      schools: 212,
      checked: false,
    },
    {
      name: "Schools that changed it themselves",
      line: "87 schools · left as they are",
      schools: 87,
      checked: false,
    },
  ],
};

const TOUCH = "(hover: none) and (pointer: coarse)";

function read(): { state: State; size: Size; principal: boolean } {
  const q = new URLSearchParams(window.location.search);
  const s = q.get("state") as State | null;
  const z = q.get("size") as Size | null;
  return {
    state: s && STATES.includes(s) ? s : "default",
    size: z && z in SCHOOLS ? z : "one",
    principal: q.get("persona") === "principal",
  };
}

export default function SchoolDayGolden() {
  const start = read();
  const [state, setState] = useState<State>(start.state);
  const size = start.size;
  const schools = SCHOOLS[size];
  const multi = schools > 1;
  const readOnly = start.principal || state === "read-only";
  const bp = useBreakpoint();
  const touch = useMediaQuery(TOUCH);
  const phone = bp === "phone";
  const desktop = bp === "desktop" && !touch;
  const toast = useHigToast();
  const [targets, setTargets] = useState<Target[]>(() =>
    multi ? TARGETS[size === "many" ? "many" : "few"] : [],
  );

  useDockPlace({
    shape: "record",
    kind: "SchoolSettings",
    back: { label: "Settings", href: "/settings" },
  });

  const go = (next: State) => {
    setState(next);
    const q = new URLSearchParams(window.location.search);
    q.set("state", next);
    window.history.replaceState(null, "", `?${q.toString()}`);
  };

  const toasted = useRef(false);
  useEffect(() => {
    if (state !== "saved" || readOnly || toasted.current) return;
    toasted.current = true;
    toast({ message: `Saved. ${DETAIL}.` });
  }, [state, readOnly, toast]);

  const changed =
    !readOnly &&
    (state === "changed" || state === "apply" || state === "saved");
  const late = changed ? "9:45 AM" : "9:40 AM";

  const v = (text: ReactNode, on?: boolean) => (
    <SettingValue readOnly={readOnly} changed={on} describedBy={CHANGE_ID}>
      {text}
    </SettingValue>
  );

  const head = (
    <PageHead
      title="School day"
      sub="Alder Ridge School"
      className={cn(desktop ? undefined : "[&>div]:mt-0")}
    />
  );

  const scopeOrg = multi ? (
    <SettingsScope by="organization" schools={schools} />
  ) : undefined;
  const scopeSchool = (what?: string) =>
    multi ? <SettingsScope by="school" what={what} /> : undefined;

  const sections = (
    <>
      <SettingsSection
        title="The bell"
        scope={scopeOrg}
        foot="Today’s bell, the Calendar and the timetable all use these times."
      >
        <SettingsRules>
          <SettingsRule icon={Sunrise}>
            School runs {v("Monday to Friday")}, from {v("9:30 AM")} to{" "}
            {v("4:00 PM")}
          </SettingsRule>
          <SettingsRule icon={Clock}>
            The day has {v("8 periods")} of {v("45 minutes")}, back to back
          </SettingsRule>
          <SettingsRule icon={Utensils}>
            Lunch is {v("11:45 AM to 12:15 PM")}, after Period 3
          </SettingsRule>
        </SettingsRules>
      </SettingsSection>
      <SettingsSection title="Attendance" scope={scopeSchool("the late time")}>
        <SettingsRules>
          <SettingsRule icon={ClipboardCheck}>
            Teachers take attendance {v("every period")}, and homeroom counts
            the day
          </SettingsRule>
          <SettingsRule icon={Timer}>
            A student who arrives after {v(late, changed)} is late
          </SettingsRule>
          <SettingsRule icon={UserCheck}>
            Staff are in once they {v("sign in at the front desk")}
          </SettingsRule>
        </SettingsRules>
      </SettingsSection>
      <SettingsSection
        title="Care before and after school"
        scope={scopeSchool()}
      >
        <SettingsRules>
          <SettingsRule icon={Sun}>
            Before-school care opens at {v("7:15 AM")}
          </SettingsRule>
          <SettingsRule icon={Moon}>
            After-school care runs until {v("6:00 PM")}, for families who signed
            up
          </SettingsRule>
        </SettingsRules>
      </SettingsSection>
      {readOnly ? (
        <ReadOnlyLine>
          {state === "offline"
            ? "You’re offline. Changes wait until you’re back."
            : "An organization admin changes these. Ask Rachel Bennett."}
        </ReadOnlyLine>
      ) : null}
    </>
  );

  const back =
    touch || phone ? (
      <a
        href="/settings"
        aria-label="Back to Settings"
        className={cn(
          "circ ef-glass-clear-control ef-press relative inline-flex h-13.5 flex-none items-center justify-center rounded-full text-[rgb(var(--text-primary))]",
          phone
            ? "w-13.5"
            : "gap-1.5 pr-5 pl-3.5 text-base leading-5 font-semibold",
          focusRingInset,
        )}
      >
        <ChevronLeft
          aria-hidden="true"
          className="h-6 w-6 text-[rgb(var(--tint))]"
        />
        {phone ? null : <span className="whitespace-nowrap">Settings</span>}
      </a>
    ) : undefined;

  const applyCount = targets
    .filter((t) => t.checked)
    .reduce((n, t) => n + t.schools, 0);

  let body: ReactNode;
  if (state === "loading") body = <SettingsSkeleton />;
  else if (state === "error")
    body = (
      <ErrorState
        title="Couldn't load the school day"
        description="Check your connection and try again. Nothing you saved is lost."
        onRetry={() => go("default")}
      />
    );
  else body = sections;

  return (
    <>
      <SettingsPage
        head={head}
        busy={state === "loading"}
        banner={
          state === "offline" ? (
            <OfflineBanner offline message="No internet. Showing what was here at 10:40 AM. Changes wait on this device and send by themselves." />
          ) : undefined
        }
      >
        {body}
        {changed && state !== "saved" ? <SaveBarRoom /> : null}
      </SettingsPage>
      {state === "changed" && !readOnly ? (
        <SaveBar
          state="changed"
          summary={<span id={CHANGE_ID}>{SUMMARY}</span>}
          detail={DETAIL}
          action={multi ? "Apply to schools" : "Save 1 change"}
          onAction={() => go(multi ? "apply" : "saved")}
          lead={back}
        />
      ) : null}
      {multi && !readOnly ? (
        <Drawer
          open={state === "apply"}
          onClose={() => go("changed")}
          title="Apply to schools"
          description={SUMMARY}
          presentation="auto"
          sheetHeight="auto"
          size="sm"
          className="max-w-100"
          footer={
            <div className="flex w-full flex-col gap-2">
              <button
                type="button"
                className="ef-btn filled touch w-full"
                aria-disabled={applyCount === 0 || undefined}
                onClick={() => applyCount > 0 && go("saved")}
              >
                Apply to {applyCount.toLocaleString("en-US")}{" "}
                {applyCount === 1 ? "school" : "schools"}
              </button>
              <button
                type="button"
                className="ef-btn plain touch w-full"
                onClick={() => go("changed")}
              >
                Cancel
              </button>
            </div>
          }
        >
          <p className="mt-0 mb-2 text-sm leading-5 text-[rgb(var(--text-secondary))]">
            Pick where the change goes. Schools you leave out keep what they
            have.
          </p>
          <ul role="list" className="m-0 list-none p-0">
            {targets.map((t, i) => (
              <li
                key={t.name}
                className="flex min-h-13 items-center gap-3 border-t border-[rgb(var(--separator))] px-4 py-2 first:border-t-0"
              >
                <span className="flex min-w-0 flex-1 flex-col">
                  <b className="text-base leading-5.5 font-medium">{t.name}</b>
                  <small className="text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">
                    {t.line}
                  </small>
                </span>
                <Checkbox
                  aria-label={t.name}
                  checked={t.checked}
                  onChange={() =>
                    setTargets((all) =>
                      all.map((x, j) =>
                        j === i ? { ...x, checked: !x.checked } : x,
                      ),
                    )
                  }
                />
              </li>
            ))}
          </ul>
        </Drawer>
      ) : null}
    </>
  );
}
