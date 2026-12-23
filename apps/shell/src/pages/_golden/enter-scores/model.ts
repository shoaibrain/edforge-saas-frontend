/**
 * Enter scores on the sample school (design `academics-classes-marks`): one
 * paper, Science · 10 A, Unit test 2, in two parts. Theory is Claire Greene's,
 * Practical Ryan Doyle's; Daniel Okafor checks it. The figures are the
 * design's, so the same steps give the same page.
 */
export type State =
  | "default"
  | "check"
  | "absent"
  | "history"
  | "offline"
  | "conflict"
  | "done"
  | "submitted"
  | "locked"
  | "reexam"
  | "unit"
  | "empty"
  | "loading"
  | "error"
  | "no-access"
  | "bring";

export type Persona = "admin" | "teacher" | "vice-principal" | "principal";

export type Reason = "absent" | "leave" | "exempt" | "withheld";

export interface Part {
  code: "theory" | "practical";
  en: string;
  full: number;
  pass: number;
  by: "me" | "ryan";
}

export const STUDENTS: readonly { name: string; sym: string; sr: string }[] = [
  ["Dylan Brooks", "2022-0708"],
  ["Blake Bennett", "2023-1004"],
  ["Theo Richardson", "2023-2040"],
  ["Adrian Powell", "2024-2854"],
  ["Samuel Russell", "2020-3742"],
  ["Leo Morgan", "2020-4778"],
  ["Alice Hamilton", "2025-5740"],
  ["Colin Barnes", "2023-6702"],
  ["Amelia Stewart", "2021-7664"],
  ["Julian Ortiz", "2026-8626"],
  ["Elena Jackson", "2024-9588"],
  ["Victor Collins", "2022-0550"],
  ["Isaac Lawson", "2020-1512"],
  ["Leah Flores", "2025-2474"],
  ["Aria Rogers", "2023-3436"],
  ["Priya Gray", "2021-4398"],
  ["Zoe Spencer", "2026-5360"],
  ["Rosa Hughes", "2024-6322"],
].map(([name, sr], i) => ({
  name,
  sr,
  sym: `10${i + 1 < 10 ? "0" : ""}${i + 1}`,
}));

export const PAPER = "Science · 10 A";
export const EXAM = "Unit test 2";
export const HEAD = "Daniel Okafor";
export const LEAVE_TO = "Feb 12";

export function partsFor(unit: boolean): Part[] {
  return unit
    ? [{ code: "theory", en: "Score", full: 20, pass: 12, by: "me" }]
    : [
        { code: "theory", en: "Theory", full: 75, pass: 45, by: "me" },
        { code: "practical", en: "Practical", full: 25, pass: 15, by: "ryan" },
      ];
}

export function figures(unit: boolean) {
  const T: number[] = [];
  const P: number[] = [];
  const LAST: number[] = [];
  for (let i = 0; i < 18; i++) {
    let t = 45 + ((i * 37) % 30);
    if (i % 7 === 3) t += 0.5;
    if (unit) t = 12 + ((i * 7) % 9);
    T.push(t);
    P.push(15 + ((i * 11) % 11));
    LAST.push(Math.min(74, Math.round(t + ((i * 5) % 9) - 4)));
  }
  if (!unit) {
    T[10] = 7;
    LAST[10] = 64;
    T[6] = 48;
  }
  return { T, P, LAST };
}

export function teacher(by: Part["by"]): string {
  return by === "ryan" ? "Ryan Doyle" : "Claire Greene";
}

export function letter(p: number): string {
  return p >= 90 ? "A" : p >= 80 ? "B" : p >= 70 ? "C" : p >= 60 ? "D" : "F";
}

export function gp(l: string): string {
  return { A: "4.0", B: "3.0", C: "2.0", D: "1.0", F: "0" }[l] ?? "0";
}

export const KIND: Record<Reason, [string, string]> = {
  absent: ["Absent", "Absent at the sitting · Hall 3, recorded by Nicole Doyle"],
  leave: ["On leave", `Medical leave until ${LEAVE_TO} · retest on Feb 12`],
  exempt: ["Exempt", "Left off the report card for this paper"],
  withheld: [
    "Withheld",
    "Result held by the principal: unfair means, see note",
  ],
};

export type Score = number | string;

export interface Sheet {
  V: Record<number, Partial<Record<Part["code"], Score>>>;
  K: Record<number, Reason>;
  kept: Record<number, boolean>;
  conflictRow: number;
}

export function startSheet(st: State, parts: Part[], unit: boolean): Sheet {
  const { T, P } = figures(unit);
  const full =
    st === "done" || st === "submitted" || st === "locked" || st === "history";
  const typedTo = full ? 18 : st === "empty" ? 0 : 11;
  const V: Sheet["V"] = {};
  const K: Sheet["K"] = {};
  for (let i = 0; i < 18; i++) {
    V[i] = {};
    for (const p of parts) {
      const have =
        p.code === "theory"
          ? i < typedTo
          : full
            ? true
            : st === "empty"
              ? false
              : i < 15;
      V[i][p.code] = have ? (p.code === "theory" ? T[i] : P[i]) : "";
    }
  }
  if (st !== "empty") {
    K[5] = "absent";
    K[17] = "leave";
  }
  if (st === "check") V[12].practical = 28;
  if (st === "reexam") {
    delete K[17];
    V[17].theory = "";
    V[17].practical = P[17];
  }
  if (full) V[10].theory = 7;
  if (st === "history") V[6].theory = 58;
  return {
    V,
    K,
    kept: full ? { 10: true } : {},
    conflictRow: st === "conflict" ? 7 : -1,
  };
}

export function typedToFor(st: State): number {
  const full =
    st === "done" || st === "submitted" || st === "locked" || st === "history";
  return full ? 18 : st === "empty" ? 0 : 11;
}
