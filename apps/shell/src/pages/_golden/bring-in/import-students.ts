import type {
  AddOutcomeGroup,
  CheckQuestionData,
  RowFix,
  RowFixColumn,
} from "@edforge/ui";

/** The approved Import students sample: Alder Ridge School bringing in students-2026.xlsx (sample school, Feb 10, 2027). */
export const FILE = {
  name: "students-2026.xlsx",
  rows: 412,
  ready: 398,
  alreadyHere: 5,
  leftOut: 9,
};

export const QUESTIONS: CheckQuestionData[] = [
  {
    id: "class-7c",
    title: '23 rows say "7C". Which class is that?',
    detail:
      "There is no 7 C this year. Your classes in Grade 7 are 7 A and 7 B.",
    options: [
      { id: "7B", label: "7 B" },
      { id: "7A", label: "7 A" },
      { id: "add", label: "Add class 7 C" },
      { id: "out", label: "Leave them out" },
    ],
  },
  {
    id: "month-first",
    title: "412 birthdays like 03/09/2014. Is the month first?",
    detail:
      "Read month first, 03/09/2014 is March 9, 2014. 2 rows have a month 13 and wait below.",
    options: [
      { id: "month", label: "Yes, month first" },
      { id: "day", label: "No, day first" },
    ],
  },
  {
    id: "kyle-twice",
    title: "2 rows are Kyle Young, same birthday",
    detail: "Rows 203 and 311, both Grade 8. The parent's mobile differs.",
    options: [
      { id: "203", label: "Keep row 203" },
      { id: "311", label: "Keep row 311" },
      { id: "two", label: "They are two children" },
    ],
  },
];

export const COLUMNS: RowFixColumn[] = [
  { id: "name", label: "Name" },
  { id: "class", label: "Class" },
  { id: "birthDate", label: "Date of birth" },
  { id: "parentMobile", label: "Parent's mobile" },
];

export const ROWS: RowFix[] = [
  {
    rowNumber: 52,
    cells: {
      name: "Eugene Kim",
      class: "8 B",
      birthDate: "13/02/2014",
      parentMobile: "(970) 555-0110",
    },
    problem: { columnId: "birthDate", message: "No month 13" },
  },
  {
    rowNumber: 118,
    cells: {
      name: "Peyton Jenkins",
      class: "5",
      birthDate: "07/19/2016",
      parentMobile: "970-55-0191",
    },
    problem: { columnId: "parentMobile", message: "9 digits" },
  },
  {
    rowNumber: 266,
    cells: {
      name: "Benjamin Sherman",
      class: "5 A",
      birthDate: "09/04/2027",
      parentMobile: "(970) 555-0174",
    },
    problem: { columnId: "birthDate", message: "After the admission date" },
  },
  {
    rowNumber: 301,
    cells: {
      name: "Angelina",
      class: "3 B",
      birthDate: "11/21/2018",
      parentMobile: "(970) 555-0112",
    },
    problem: { columnId: "name", message: "Family name missing" },
    label: "Angelina Porter",
  },
];

export const MATCH = [
  {
    sourceColumn: "Student Name",
    samples: "Alyssa Rivera, Benjamin Bennett…",
    field: "Name",
  },
  {
    sourceColumn: "DOB",
    samples: "03/09/2014, 11/02/2015…",
    field: "Date of birth",
  },
  { sourceColumn: "Class", samples: "3A, 3B, 7C…", field: "Class and section" },
  {
    sourceColumn: "Parent Mobile",
    samples: "(970) 555-01…",
    field: "Parent's mobile",
  },
  { sourceColumn: "Remarks", samples: "Bus, residence…", field: null },
];

const one = (id: string, label: string, count: number): AddOutcomeGroup => ({
  id,
  label,
  sections: [{ id: "all", count, note: "added" }],
});
const many = (
  id: string,
  label: string,
  counts: number[],
): AddOutcomeGroup => ({
  id,
  label,
  sections: counts.map((count, i) => ({
    id: "ABC"[i],
    label: "ABC"[i],
    count,
    note: "added",
  })),
});

export const OUTCOME: AddOutcomeGroup[] = [
  one("k", "Kindergarten", 15),
  one("g1", "Grade 1", 15),
  one("g2", "Grade 2", 15),
  many("g3", "Grade 3", [15, 14]),
  many("g4", "Grade 4", [15, 15]),
  many("g5", "Grade 5", [15, 15]),
  many("g6", "Grade 6", [15, 15]),
  many("g7", "Grade 7", [15, 14]),
  many("g8", "Grade 8", [15, 14, 15]),
  many("g9", "Grade 9", [16, 15, 15]),
  many("g10", "Grade 10", [15, 14, 14]),
  many("g11", "Grade 11", [16, 16]),
  many("g12", "Grade 12", [15, 15]),
];

export const SHEET_TABS = [
  {
    id: "g3-7",
    name: "Grade 3-7",
    rowCount: 247,
    sample: "Alyssa Rivera, Benjamin Bennett, Christina Greene",
  },
  {
    id: "g8-12",
    name: "Grade 8-12",
    rowCount: 165,
    sample: "Mason Cooper, Nina Rivera, Preston Miller",
  },
  { id: "fees", name: "Fees", sample: "No student names in it" },
];
