/**
 * Public door golden page: Join (design 2.0.1,
 * modules/onboarding/join/invited.html), shown outside the app frame at
 * /dev/door/join?persona=&state=. This story draws the cases with one column:
 * expired, wrong-person and error for every role, and set-password for a
 * parent or a student (who came in with the letter's code). The cases with
 * the person's paper or letter beside the column wait for the papers parts.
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
  SchoolCrest,
  type SchoolPaperBrand,
} from "@edforge/ui";
import { JOINERS, SCHOOL, type Persona } from "./people";

type State = "set-password" | "expired" | "wrong-person" | "error";
const STATES: readonly State[] = [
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
  const [password, setPassword] = useState("alder-ridge-26");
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

  const long = password.length >= 12;
  return (
    <Door crest={crest} foot={notYou}>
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
