/**
 * Who opens a Join link at Alder Ridge School (design 2.0.1,
 * modules/onboarding/join/invited.html; sample-school/school.json). `family`:
 * parents and students come in with the code on the school's letter; staff
 * with a link.
 */
export type Persona =
  | "teacher"
  | "parent"
  | "student"
  | "principal"
  | "vice-principal"
  | "accountant"
  | "staff"
  | "nurse"
  | "counselor"
  | "librarian"
  | "warden"
  | "driver"
  | "helper"
  | "caretaker";

export interface Joiner {
  name: string;
  /** What the school says they are: "…added you to Alder Ridge School as <as>." */
  as: string;
  /** How they sign in: an email, or a student ID. */
  signIn: string;
  family?: boolean;
  /** The sign-in field's label when it isn't "You sign in with" / "Your email". */
  field?: string;
}

export const JOINERS: Record<Persona, Joiner> = {
  teacher: {
    name: "Claire Greene",
    as: "Math teacher and homeroom teacher of Grade 8 B",
    signIn: "claire.greene@alderridge.example",
  },
  parent: {
    name: "Sarah Carter",
    as: "Ethan and Anna’s parent",
    signIn: "sarah.carter@example.com",
    family: true,
  },
  student: {
    name: "Ethan Carter",
    as: "a student in Grade 8 B",
    signIn: "ID 2024-0412",
    family: true,
    field: "Your student ID number",
  },
  principal: {
    name: "Margaret Whitfield",
    as: "principal",
    signIn: "margaret.whitfield@alderridge.example",
  },
  "vice-principal": {
    name: "Daniel Okafor",
    as: "vice principal and exam coordinator",
    signIn: "daniel.okafor@alderridge.example",
  },
  accountant: {
    name: "Kevin Doyle",
    as: "accountant",
    signIn: "kevin.doyle@alderridge.example",
  },
  staff: {
    name: "Nathan Lawson",
    as: "office assistant",
    signIn: "nathan.lawson@alderridge.example",
  },
  nurse: {
    name: "Grace Holloway",
    as: "school nurse",
    signIn: "grace.holloway@alderridge.example",
  },
  counselor: {
    name: "Priscilla Nguyen",
    as: "counselor",
    signIn: "priscilla.nguyen@alderridge.example",
  },
  librarian: {
    name: "Sabrina Morales",
    as: "librarian",
    signIn: "sabrina.morales@alderridge.example",
  },
  warden: {
    name: "Diane Sherman",
    as: "head of the girls’ residence",
    signIn: "diane.sherman@alderridge.example",
  },
  driver: {
    name: "Robert Turner",
    as: "driver of Bus 2",
    signIn: "robert.turner@alderridge.example",
  },
  helper: {
    name: "Walter Dawson",
    as: "bus aide on Bus 2",
    signIn: "walter.dawson@alderridge.example",
  },
  caretaker: {
    name: "Karen Turner",
    as: "after-school care lead",
    signIn: "karen.turner@alderridge.example",
  },
};

export const SCHOOL = {
  name: "Alder Ridge School",
  short: "Alder Ridge",
  // guardrail-allow style/colour-literal: the school's own brand colour is data (school.json), drawn on its crest
  color: "#1d3a6e",
  monogram: "AR",
  office: "(970) 555-0145",
} as const;
