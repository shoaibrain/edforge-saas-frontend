import type { AddOutcomeGroup, CheckQuestionData, RowFix, RowFixColumn } from '@edforge/ui'

/** The review's sample: Scoggins Middle School importing students-2083.xlsx on 2 Poush. */
export const FILE = { name: 'students-2083.xlsx', rows: 412, ready: 398, alreadyHere: 5 }

export const QUESTIONS: CheckQuestionData[] = [
  {
    id: 'class-7c',
    title: '23 rows say "7C". Which class is that?',
    detail: 'There is no 7 C this year. Your classes in Grade 7 are 7 A and 7 B.',
    options: [
      { id: '7B', label: '7 B' },
      { id: '7A', label: '7 A' },
      { id: 'add', label: 'Add class 7 C' },
      { id: 'out', label: 'Leave them out' },
    ],
  },
  {
    id: 'dates-bs',
    title: '412 birthdays like 2071/04/12. Are they in BS?',
    detail: 'Read as BS, 2071/04/12 is 27 Jul 2014. 2 rows have a month 13 and wait below.',
    options: [
      { id: 'bs', label: 'Yes, BS' },
      { id: 'ad', label: 'No, AD' },
    ],
  },
  {
    id: 'kiran-twice',
    title: '2 rows are Kiran Yadav, same birthday',
    detail: "Rows 203 and 311, both Grade 6. The guardian's mobile differs.",
    options: [
      { id: '203', label: 'Keep row 203' },
      { id: '311', label: 'Keep row 311' },
      { id: 'two', label: 'They are two children' },
    ],
  },
]

export const COLUMNS: RowFixColumn[] = [
  { id: 'name', label: 'Name' },
  { id: 'class', label: 'Class' },
  { id: 'birthDate', label: 'Date of birth' },
  { id: 'guardianMobile', label: "Guardian's mobile" },
]

export const ROWS: RowFix[] = [
  { rowNumber: 52, cells: { name: 'Ujjwal Khadka', class: '7 B', birthDate: '2071/13/02', guardianMobile: '9841-552310' }, problem: { columnId: 'birthDate', message: 'No month 13' } },
  { rowNumber: 118, cells: { name: 'Pragya Joshi', class: '5', birthDate: '2073/02/19', guardianMobile: '9841-22091' }, problem: { columnId: 'guardianMobile', message: '9 digits' } },
  { rowNumber: 266, cells: { name: 'Bibek Sherpa', class: '3 A', birthDate: '2083/01/04', guardianMobile: '9803-118274' }, problem: { columnId: 'birthDate', message: 'After the admission date' } },
  { rowNumber: 301, cells: { name: 'Anjali', class: '1 B', birthDate: '2077/08/21', guardianMobile: '9851-004512' }, problem: { columnId: 'name', message: 'Family name missing' } },
]

export const MATCH = [
  { sourceColumn: 'Student Name', samples: 'Aayusha Rai, Bibek Thapa…', field: 'Name' },
  { sourceColumn: 'DOB', samples: '2071/04/12, 2072/11/03…', field: 'Date of birth' },
  { sourceColumn: 'Class', samples: '1A, 1B, 7C…', field: 'Class and section' },
  { sourceColumn: 'Parent Mobile', samples: '9841…, 9803…', field: "Guardian's mobile" },
  { sourceColumn: 'Remarks', samples: 'Bus, hostel…', field: null },
]

const one = (id: string, label: string, count: number): AddOutcomeGroup => ({ id, label, sections: [{ id: 'all', count, note: 'added' }] })
const two = (id: string, label: string, a: number, b: number): AddOutcomeGroup => ({
  id,
  label,
  sections: [
    { id: 'A', label: 'A', count: a, note: 'added' },
    { id: 'B', label: 'B', count: b, note: 'added' },
  ],
})

export const OUTCOME: AddOutcomeGroup[] = [
  one('nur', 'Nursery', 11),
  one('lkg', 'LKG', 17),
  one('ukg', 'UKG', 20),
  two('g1', 'Grade 1', 22, 21),
  two('g2', 'Grade 2', 23, 22),
  two('g3', 'Grade 3', 24, 23),
  two('g4', 'Grade 4', 25, 24),
  one('g5', 'Grade 5', 24),
  one('g6', 'Grade 6', 24),
  two('g7', 'Grade 7', 25, 32),
  one('g8', 'Grade 8', 32),
  one('g9', 'Grade 9', 16),
  one('g10', 'Grade 10', 13),
]

export const SHEET_TABS = [
  { id: 'g1-5', name: 'Grade 1-5', rowCount: 247, sample: 'Aayusha Rai, Bibek Thapa, Kritika Gurung' },
  { id: 'g6-10', name: 'Grade 6-10', rowCount: 165, sample: 'Manish Karki, Nisha Rai, Prabin Magar' },
  { id: 'fees', name: 'Fees', sample: 'No student names in it' },
]
