/**
 * The Task golden page's figures: Bill students on the sample school, Alder
 * Ridge School, Wed Feb 10, 2027 (design-v2 finance FIGURES.md, people from
 * sample-school/school.json). Grades 6 to 8 pay $4,500 a month; residence
 * $2,850; transport $380.
 */
export interface GoldenFee {
  id: string;
  title: string;
  detail: string;
  amount: number;
  /** Students it applies to; absent = every student billed. */
  per?: number;
  on: boolean;
}

export const STUDENTS = 34;

export const FEES: GoldenFee[] = [
  {
    id: "tuition",
    title: "Tuition, February",
    detail: "Grades 6 to 8 fee structure",
    amount: 4500,
    on: true,
  },
  {
    id: "transport",
    title: "Transport fee, February",
    detail: "Bus riders · 9 students",
    amount: 380,
    per: 9,
    on: true,
  },
  {
    id: "residence",
    title: "Residence fee, February",
    detail: "Boarders · 3 students",
    amount: 2850,
    per: 3,
    on: true,
  },
  {
    id: "trip",
    title: "Field trip to the Denver Museum of Nature & Science",
    detail: "Optional · only families who said yes, 19",
    amount: 45,
    per: 19,
    on: false,
  },
];

export interface GoldenFamily {
  guardian: string;
  child: string;
  grade: string;
  initials: string;
  invoice: string;
}

/** The four families the preview pages through, in the design's order (kids 0, 1, 2, 12). */
export const FAMILIES: GoldenFamily[] = [
  {
    guardian: "Sarah Carter",
    child: "Ethan Carter",
    grade: "Grade 8 B",
    initials: "EC",
    invoice: "0533",
  },
  {
    guardian: "Brenda Cooper",
    child: "Penelope Cooper",
    grade: "Grade 8 B",
    initials: "PC",
    invoice: "0534",
  },
  {
    guardian: "Harold Bennett",
    child: "Ryan Bennett",
    grade: "Grade 8 A",
    initials: "RB",
    invoice: "0535",
  },
  {
    guardian: "Dorothy Porter",
    child: "Summer Porter",
    grade: "Grade 8 A",
    initials: "SP",
    invoice: "0536",
  },
];

/** The faces on "Reaches 34 families": kids 0 to 5. */
export const REACH = [
  "Ethan Carter",
  "Penelope Cooper",
  "Ryan Bennett",
  "Chloe Greene",
  "Brady Miller",
  "Nina Turner",
];
export const UNREACHED = ["Ryan Bennett", "Summer Porter"];

export const OUT = [
  {
    id: "now",
    label: "Message to each parent now",
    detail: "In the app or by email, as they chose. The invoice is attached.",
  },
  {
    id: "tomorrow",
    label: "Message tomorrow at 10:00 AM",
    detail: "Families get it at a calm hour.",
  },
  {
    id: "print",
    label: "Don’t send; I’ll print them",
    detail: "One page per family, in class order, by name.",
  },
];

export function total(fees: GoldenFee[]): number {
  return fees.reduce(
    (sum, f) => (f.on ? sum + (f.per ?? STUDENTS) * f.amount : sum),
    0,
  );
}

/** Which fees one family's invoice carries, as the design draws them. */
export function linesFor(
  index: number,
  fees: GoldenFee[],
): { title: string; amount: number }[] {
  return fees
    .filter((f) => f.on)
    .filter((f) => f.id !== "residence")
    .filter((f) => f.id !== "transport" || index === 1)
    .filter((f) => f.id !== "trip" || index === 0)
    .map((f) => ({ title: f.title, amount: f.amount }));
}

export const money = (n: number) => `$${n.toLocaleString("en-US")}`;
export const num = (n: number) => n.toLocaleString("en-US");
