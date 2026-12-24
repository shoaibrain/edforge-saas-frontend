/**
 * Public door golden page: Join (design 2.0.2,
 * modules/onboarding/join/invited.html), shown outside the app frame at
 * /dev/door/join?persona=&state=. Every door state for every role: opened and
 * set-password (staff with their Monday beside the form, a parent or student
 * first with the school's letter and its code), expired, wrong-person and
 * error. The first look after joining is its own story.
 */
import { useState } from "react";
import { RefreshCw } from "lucide-react";
import {
  Door,
  DoorActions,
  DoorCrest,
  DoorField,
  DoorLede,
  DoorLink,
  DoorTitle,
  Preview,
  SchoolCrest,
  useDayDevice,
  type SchoolPaperBrand,
} from "@edforge/ui";
import { peekOf } from "./days";
import { Made } from "./Made";
import { JOINERS, SCHOOL, type Persona } from "./people";

type State = "opened" | "set-password" | "expired" | "wrong-person" | "error";
const STATES: readonly State[] = [
  "opened",
  "set-password",
  "expired",
  "wrong-person",
  "error",
];

const BRAND: SchoolPaperBrand = {
  name: { en: SCHOOL.name },
  color: SCHOOL.color,
  monogram: SCHOOL.monogram,
  crest: "shield",
};

function initial(): { persona: Persona; state: State } {
  const q = new URLSearchParams(window.location.search);
  const persona = q.get("persona") as Persona | null;
  const state = q.get("state") as State | null;
  return {
    persona: persona && persona in JOINERS ? persona : "parent",
    state: state && STATES.includes(state) ? state : "set-password",
  };
}

export default function JoinGolden() {
  const [{ persona, state }, setView] = useState(initial);
  // The drawn set-password state has a long enough password typed.
  const [password, setPassword] = useState(
    state === "set-password" ? "alder-ridge-26" : "",
  );
  const [code, setCode] = useState("");
  const device = useDayDevice();
  const go = (next: State) => () => {
    setView({ persona, state: next });
    const q = new URLSearchParams(window.location.search);
    q.set("state", next);
    window.history.replaceState(null, "", `?${q.toString()}`);
    window.scrollTo(0, 0);
  };
  const p = JOINERS[persona];
  const first = p.name.split(" ")[0];
  const crest = (
    <DoorCrest
      name={SCHOOL.name}
      crest={
        <SchoolCrest brand={BRAND} size={48} label={`${SCHOOL.name} logo`} />
      }
    />
  );
  const notYou = (
    <>
      Not {first}?{" "}
      <DoorLink onPress={go("wrong-person")}>Close this link</DoorLink>
    </>
  );

  if (state === "wrong-person") {
    return (
      <Door foot="You can close this page.">
        <DoorTitle>This link is closed</DoorTitle>
        <DoorLede>
          Nothing was opened, and nobody can use it again. The office has been
          told, so the right person gets a new one.
        </DoorLede>
      </Door>
    );
  }

  if (state === "expired") {
    return (
      <Door
        crest={crest}
        foot={`New email address? Call the office at ${SCHOOL.office}.`}
      >
        <DoorTitle>
          {p.family ? "This code has run out" : "This link has run out"}
        </DoorTitle>
        <DoorLede>
          It worked for 14 days. A new one can go to{" "}
          {persona === "parent"
            ? "the email the school has for you"
            : "your school email"}{" "}
          now, without asking the office.
        </DoorLede>
        <DoorActions>
          <button type="button" className="ef-btn filled">
            Send a new one
          </button>
        </DoorActions>
      </Door>
    );
  }

  if (state === "error") {
    return (
      <Door crest={crest} foot={notYou}>
        <DoorTitle>That didn’t go through</DoorTitle>
        <DoorLede>
          The connection dropped before the password was saved. Nothing is lost;
          try once more.
        </DoorLede>
        <DoorActions>
          <button
            type="button"
            className="ef-btn filled"
            onClick={go("set-password")}
          >
            <RefreshCw aria-hidden="true" />
            Try again
          </button>
        </DoorActions>
      </Door>
    );
  }

  if (state === "opened" && p.family) {
    return (
      <Door
        sideOn="letter"
        side={
          <div className="grid justify-items-center dark:[&_.ed-leaf]:brightness-[.78] dark:[&_.ed-leaf]:saturate-[.8]">
            <Preview
              kind="home"
              face={{ is: "ready", pages: [] }}
              size={{
                w: device === "phone" ? 168 : device === "ipad" ? 380 : 440,
              }}
            />
          </div>
        }
        foot={`Can’t find it? The office can print another: ${SCHOOL.office}.`}
      >
        <DoorTitle>Type the code from the school’s letter</DoorTitle>
        <DoorLede>
          {persona === "student"
            ? "It came by mail with your name on it. The code is yours alone."
            : `It came by mail this week. One code covers all your children at ${SCHOOL.short}.`}
        </DoorLede>
        <DoorField
          label="Code"
          autoComplete="one-time-code"
          autoFocus
          placeholder="ABCD-1234"
          value={code}
          onChange={setCode}
        />
        <DoorActions>
          <button
            type="button"
            className="ef-btn filled"
            onClick={go("set-password")}
          >
            Continue
          </button>
        </DoorActions>
      </Door>
    );
  }

  const long = password.length >= 12;
  const peek = device === "phone" && !p.family ? peekOf(persona) : null;
  return (
    <Door
      crest={crest}
      foot={notYou}
      side={p.family ? undefined : <Made persona={persona} />}
      sideOn={p.family ? undefined : "made"}
    >
      {peek ? (
        <p className="m-0 mb-4 text-sm leading-5 text-[rgb(var(--text-secondary))]">
          <b className="font-semibold text-[rgb(var(--text-primary))]">
            Monday, {peek.time}
          </b>{" "}
          · {peek.line}
        </p>
      ) : null}
      {/* guardrail-allow copy/welcome-banner: the approved Join title (onboarding/join/invited.html), not a banner */}
      <DoorTitle>Welcome, {first}</DoorTitle>
      <DoorLede>
        {p.family
          ? "The code is right. Choose a password and you’re in."
          : `Rachel Bennett added you to ${SCHOOL.name} as ${p.as}. Your Monday is already there.`}
      </DoorLede>
      <DoorField
        label={p.field ?? (p.family ? "Your email" : "You sign in with")}
        value={p.signIn}
        type={persona === "student" ? "text" : "email"}
        autoComplete="username"
        readOnly={persona !== "parent"}
        hint={
          persona === "parent"
            ? "From the school’s records. Change it if you use another."
            : undefined
        }
      />
      <DoorField
        label="Choose a password"
        type="password"
        autoComplete="new-password"
        autoFocus
        value={password}
        onChange={setPassword}
        hint={long ? "Long enough." : "12 characters or more"}
      />
      <DoorActions>
        <button type="button" className="ef-btn filled">
          Join {SCHOOL.short}
        </button>
      </DoorActions>
    </Door>
  );
}
