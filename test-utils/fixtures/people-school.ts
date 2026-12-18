/**
 * The People school: Janata Secondary School on Wednesday 1 Poush 2083
 * (16 December 2026), as one dataset every People screen test reads.
 *
 * Built from one table, like parity-school.ts: the staff roster, today's
 * attendance, leave, hostel and buses are generated from the design review's
 * fixture (design-review/src/people/kit.js and screens/*.js), so parts add up
 * to wholes. Every record is typed with an @aibrains/shared-types response
 * type and is checked against the matching zod schema in
 * test-utils/mocks/people/__tests__/people-fixtures.test.ts.
 *
 * Variants: `peopleSchool` (the 48-person default), `bigPeopleSchool` (the
 * design's "big": 160 staff, six hostels, 14 buses), `emptyPeopleSchool`
 * (a new school with nothing added) and `buildPeopleSchool({ staff: 400 })`.
 *
 * Calendar: Saturdays are closed, 10 Poush is Christmas Day (25 Dec) and 15
 * Poush is Tamu Lhosar (30 Dec). BS dates come from the shared converter.
 * There is no leave allowance anywhere: the school has set no leave policy.
 */

import { bsToGregorian, gregorianToBs } from '@aibrains/shared-types'
import type {
  DepartmentResponseDto,
  LeaveRequestResponseDto,
  LeaveStatus,
  LeaveType,
  PeopleAuditEventDto,
  ResidenceOccupancyResponseDto,
  ResidenceResponseDto,
  ResidenceRoomResponseDto,
  ResidencyResponseDto,
  ResidentialLeaveResponseDto,
  RollCallAlertsResponseDto,
  RollCallSheetResponseDto,
  StaffAttendanceDayDto,
  StaffAttendanceEntryDto,
  StaffAttendanceStatus,
  StaffResponseDto,
  StaffSummaryDto,
  StudentBusViewDto,
  TransportAssignmentResponseDto,
  TransportRiderDto,
  TransportRouteResponseDto,
  TransportVehicleResponseDto,
  TripViewDto,
  UserListItemDto,
} from '@aibrains/shared-types'

// ---------------------------------------------------------------------------
// ids and dates
// ---------------------------------------------------------------------------

/** A stable v4-shaped uuid: `ns` names the kind of thing, `n` the thing. */
export function uuid(ns: number, n: number): string {
  const hex = (v: number, len: number) => v.toString(16).padStart(len, '0')
  return `${hex(ns, 8)}-0000-4000-8000-${hex(n, 12)}`
}

const NS = { tenant: 9, school: 10, year: 11, staff: 1, dept: 2, user: 3, leave: 4, residence: 5, room: 6, residency: 7, student: 8, rleave: 12, vehicle: 13, route: 14, trip: 15, audit: 16, section: 17, assignment: 18 } as const

export const PEOPLE_IDS = {
  tenantId: uuid(NS.tenant, 1),
  schoolId: uuid(NS.school, 1),
  academicYearId: uuid(NS.year, 1),
} as const

export const SCHOOL_NAME = 'Janata Secondary School'
/** Wednesday 1 Poush 2083. */
export const PEOPLE_TODAY = '2026-12-16'
/** 9:40 AM in Nepal, the moment every screen is drawn at. */
export const PEOPLE_NOW = '2026-12-16T03:55:00.000Z'

const DAY_MS = 86_400_000
export function addDays(iso: string, n: number): string {
  return new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10)
}
export function weekdayOf(iso: string): number {
  return new Date(`${iso}T00:00:00Z`).getUTCDay()
}
/** A day of Poush 2083 as an ISO date, through the shared converter. */
export const poush = (day: number): string => bsToGregorian(2083, 9, day)
/** A day of Mangsir 2083 as an ISO date. */
export const mangsir = (day: number): string => bsToGregorian(2083, 8, day)

/** Days the school is shut by name: the two festivals. Saturdays are shut without a name. */
export const HOLIDAYS: Readonly<Record<string, string>> = {
  [poush(10)]: 'Christmas Day',
  [poush(15)]: 'Tamu Lhosar',
}
export const isSchoolDay = (iso: string): boolean => weekdayOf(iso) !== 6 && !(iso in HOLIDAYS)
export const schoolDaysBetween = (from: string, to: string): number => {
  let n = 0
  for (let d = from; d <= to; d = addDays(d, 1)) if (isSchoolDay(d)) n += 1
  return n
}
/** The BS date of an ISO day, "1 Poush 2083". */
const BS_MONTHS = ['Baishakh', 'Jestha', 'Asar', 'Shrawan', 'Bhadra', 'Ashwin', 'Kartik', 'Mangsir', 'Poush', 'Magh', 'Falgun', 'Chaitra']
export function bsLabel(iso: string): string {
  const b = gregorianToBs(iso)
  return `${b.day} ${BS_MONTHS[b.month - 1]} ${b.year}`
}
const at = (iso: string, time: string) => `${iso}T${time}:00.000Z`
/** A Nepal wall-clock time on an ISO day, as a UTC instant. */
export function nepal(iso: string, hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number)
  return new Date(Date.parse(`${iso}T00:00:00Z`) + ((h * 60 + m) - 345) * 60_000).toISOString()
}

// ---------------------------------------------------------------------------
// the people (names, jobs and Devanagari as the design has them)
// ---------------------------------------------------------------------------

export type DesignRole = 'Principal' | 'VicePrincipal' | 'Teacher' | 'Accountant' | 'Counselor' | 'Nurse' | 'Librarian' | 'Staff' | 'Warden' | 'Driver' | 'Caretaker'

export interface DesignPerson {
  key: string
  en: string
  ne: string
  job: string
  jobNe: string
  dept: string
  since?: number
  /** Classes taught, as the design writes them ("9 A, 10 B"). */
  classes?: string
  role: DesignRole
  isNew?: boolean
}

const P = (key: string, en: string, ne: string, job: string, jobNe: string, dept: string, role: DesignRole, extra: Partial<DesignPerson> = {}): DesignPerson => ({ key, en, ne, job, jobNe, dept, role, ...extra })

const NAMED: DesignPerson[] = [
  P('s01', 'Bishnu Prasad Gautam', 'बिष्णु प्रसाद गौतम', 'Principal', 'प्रधानाध्यापक', 'Leadership', 'Principal', { since: 2071 }),
  P('s02', 'Kamala Shrestha', 'कमला श्रेष्ठ', 'Vice principal', 'सह-प्रधानाध्यापक', 'Leadership', 'VicePrincipal', { since: 2074 }),
  P('s03', 'Sita Adhikari', 'सीता अधिकारी', 'Teacher · Mathematics', 'शिक्षक · गणित', 'Secondary', 'Teacher', { since: 2076, classes: '9 A, 10 B' }),
  P('s04', 'Ramesh KC', 'रमेश केसी', 'Teacher · Science', 'शिक्षक · विज्ञान', 'Secondary', 'Teacher', { since: 2078, classes: '8 A, 9 B' }),
  P('s05', 'Anjali Tamang', 'अञ्जली तामाङ', 'Teacher · English', 'शिक्षक · अङ्ग्रेजी', 'Primary', 'Teacher', { since: 2079, classes: '4 A' }),
  P('s06', 'Prakash Rai', 'प्रकाश राई', 'Teacher · Social studies', 'शिक्षक · सामाजिक', 'Lower secondary', 'Teacher', { since: 2075, classes: '6 B, 7 A' }),
  P('s07', 'Sunita Magar', 'सुनिता मगर', 'Teacher · Nepali', 'शिक्षक · नेपाली', 'Primary', 'Teacher', { since: 2080, classes: '3 A' }),
  P('s08', 'Hari Bahadur Thapa', 'हरि बहादुर थापा', 'Accountant', 'लेखापाल', 'Office', 'Accountant', { since: 2072 }),
  P('s09', 'Gita Poudel', 'गीता पौडेल', 'Counselor', 'परामर्शदाता', 'Student care', 'Counselor', { since: 2081 }),
  P('s10', 'Dipendra Karki', 'दिपेन्द्र कार्की', 'Teacher · Computer', 'शिक्षक · कम्प्युटर', 'Secondary', 'Teacher', { since: 2082, classes: '9 A, 10 A' }),
  P('s11', 'Manisha Gurung', 'मनिषा गुरुङ', 'School nurse', 'विद्यालय नर्स', 'Student care', 'Nurse', { since: 2080 }),
  P('s12', 'Rajendra Bhattarai', 'राजेन्द्र भट्टराई', 'Teacher · Health and PE', 'शिक्षक · स्वास्थ्य', 'Lower secondary', 'Teacher', { since: 2073, classes: '7 B' }),
  P('s13', 'Sabina Maharjan', 'सबिना महर्जन', 'Librarian', 'पुस्तकालय अध्यक्ष', 'Library', 'Librarian', { since: 2079 }),
  P('s14', 'Nabin Lama', 'नबिन लामा', 'Office assistant', 'कार्यालय सहयोगी', 'Office', 'Staff', { since: 2081 }),
  P('s15', 'Dil Kumari Sherpa', 'दिल कुमारी शेर्पा', 'Warden · Girls hostel', 'वार्डेन · छात्रा छात्रावास', 'Residence', 'Warden', { since: 2077 }),
  P('s16', 'Ram Bahadur Tamang', 'राम बहादुर तामाङ', 'Driver · Bus 2', 'चालक · बस २', 'Transport', 'Driver', { since: 2078 }),
  P('s17', 'Pooja Yadav', 'पूजा यादव', 'Teacher · Mathematics', 'शिक्षक · गणित', 'Lower secondary', 'Teacher', { since: 2082, classes: '6 A' }),
  P('s18', 'Suresh Chaudhary', 'सुरेश चौधरी', 'Warden · Boys hostel', 'वार्डेन · छात्र छात्रावास', 'Residence', 'Warden', { since: 2079 }),
  P('s19', 'Laxmi Bhandari', 'लक्ष्मी भण्डारी', 'Teacher · Early years', 'शिक्षक · बाल विकास', 'Early years', 'Teacher', { since: 2074, classes: 'UKG' }),
  P('s20', 'Ganesh Pandey', 'गणेश पाण्डे', 'Driver · Bus 1', 'चालक · बस १', 'Transport', 'Driver', { since: 2076 }),
  P('s21', 'Rekha Sapkota', 'रेखा सापकोटा', 'Teacher · Science', 'शिक्षक · विज्ञान', 'Secondary', 'Teacher', { since: 2083, classes: '10 A', isNew: true }),
  P('s22', 'Bikash Dahal', 'बिकास दाहाल', 'Helper · Bus 2', 'सहयोगी · बस २', 'Transport', 'Staff', { since: 2080 }),
  P('s23', 'Kiran Limbu', 'किरण लिम्बु', 'Teacher · Music', 'शिक्षक · सङ्गीत', 'Primary', 'Teacher', { since: 2077, classes: '2 A, 5 A' }),
  P('s25', 'Kamala Tamang', 'कमला तामाङ', 'Caretaker · Putali room', 'हेरचाहकर्ता · पुतली कोठा', 'Student care', 'Caretaker', { since: 2081 }),
  P('s26', 'Gita Rai', 'गीता राई', 'Teacher · Nursery A', 'शिक्षक · नर्सरी A', 'Early years', 'Teacher', { since: 2080, classes: 'Nursery A' }),
  P('s27', 'Maiya Thapa', 'माया थापा', 'Helper · Bus 1', 'सहयोगी · बस १', 'Transport', 'Staff', { since: 2081 }),
  P('s24', 'Asmita Ghimire', 'अस्मिता घिमिरे', 'Teacher · Nepali', 'शिक्षक · नेपाली', 'Secondary', 'Teacher', { since: 2081, classes: '9 B' }),
]

const MORE = ['Sujata Karki|सुजाता कार्की', 'Bimal Rana|बिमल राना', 'Nirmala Joshi|निर्मला जोशी', 'Deepak Shah|दीपक साह', 'Uma Bista|उमा बिष्ट', 'Rabin Thakuri|रबिन ठकुरी', 'Sarala KC|सरला केसी', 'Mukesh Jha|मुकेश झा', 'Anita Lama|अनिता लामा', 'Bharat Oli|भरत ओली', 'Kopila Rai|कोपिला राई', 'Santosh Bhatt|सन्तोष भट्ट', 'Rupa Tharu|रूपा थारू', 'Gopal Khadka|गोपाल खड्का', 'Sunil Mahato|सुनिल महतो', 'Durga Neupane|दुर्गा न्यौपाने', 'Bina Shahi|बिना शाही', 'Kamal Pun|कमल पुन', 'Saraswati Kafle|सरस्वती काफ्ले', 'Yam Bhusal|यम भुसाल', 'Hira Malla|हीरा मल्ल', 'Tika Rawal|टीका रावल', 'Shanti Sunar|शान्ति सुनार', 'Arjun Dhami|अर्जुन धामी']
const FILLER_DEPTS = ['Secondary', 'Lower secondary', 'Primary', 'Early years', 'Office', 'Transport', 'Student care']

/** The roster as kit.allStaff(total) draws it: the named people, then quieter colleagues. */
export function designStaff(total: number): DesignPerson[] {
  const out = NAMED.slice(0, total)
  for (let i = 0; out.length < total; i += 1) {
    const [en, ne] = MORE[i % MORE.length].split('|')
    const round = Math.floor(i / MORE.length)
    out.push(P(`x${i}`, round ? `${en} ${round + 1}` : en, round ? `${ne} ${round + 1}` : ne, 'Staff', 'कर्मचारी', FILLER_DEPTS[i % FILLER_DEPTS.length], 'Staff', { since: 2075 + (i % 8) }))
  }
  return out
}

/** The ten departments the roster sits in, in the order the staff room is drawn. */
const DEPARTMENTS = [
  ['Leadership', 'LEAD'], ['Secondary', 'SEC'], ['Lower secondary', 'LSEC'], ['Primary', 'PRI'], ['Early years', 'EY'],
  ['Student care', 'CARE'], ['Library', 'LIB'], ['Office', 'OFF'], ['Residence', 'RES'], ['Transport', 'TRN'],
] as const

// ---------------------------------------------------------------------------
// the hostel: the design's girls' hostel, 40 beds in 10 rooms, 36 girls
// ---------------------------------------------------------------------------

export interface Boarder {
  key: string
  en: string
  ne: string
  class: string
  room: string
  bed: number
}

const B = (key: string, en: string, ne: string, cls: string, room: string, bed: number): Boarder => ({ key, en, ne, class: cls, room, bed })

export const GIRLS_HOSTEL: readonly Boarder[] = [
  B('b01', 'Aarati Shrestha', 'आरती श्रेष्ठ', 'Class 9 A', 'G-11', 1), B('b02', 'Puja Gurung', 'पूजा गुरुङ', 'Class 9 A', 'G-11', 2), B('b03', 'Sushmita Rai', 'सुस्मिता राई', 'Class 10 B', 'G-11', 3), B('b04', 'Nisha Tamang', 'निशा तामाङ', 'Class 8 A', 'G-11', 4),
  B('b05', 'Kabita Magar', 'कविता मगर', 'Class 7 A', 'G-12', 1), B('b06', 'Rojina Limbu', 'रोजिना लिम्बु', 'Class 7 B', 'G-12', 2), B('b07', 'Anita Thapa', 'अनिता थापा', 'Class 8 B', 'G-12', 3),
  B('b08', 'Srijana Karki', 'सृजना कार्की', 'Class 10 A', 'G-13', 1), B('b09', 'Bimala Sherpa', 'बिमला शेर्पा', 'Class 10 A', 'G-13', 2), B('b10', 'Asmita Bhandari', 'अस्मिता भण्डारी', 'Class 9 B', 'G-13', 3), B('b11', 'Pratikshya Poudel', 'प्रतीक्षा पौडेल', 'Class 9 B', 'G-13', 4),
  B('b12', 'Samjhana Lama', 'सम्झना लामा', 'Class 6 A', 'G-14', 1), B('b13', 'Manju Chaudhary', 'मन्जु चौधरी', 'Class 6 A', 'G-14', 2), B('b14', 'Sabina Rai', 'सबिना राई', 'Class 6 B', 'G-14', 3),
  B('b15', 'Kritika Adhikari', 'कृतिका अधिकारी', 'Class 8 A', 'G-15', 1), B('b16', 'Yangchen Sherpa', 'याङ्चेन शेर्पा', 'Class 8 B', 'G-15', 2),
  B('g01', 'Sarita Gurung', 'सरिता गुरुङ', 'Class 6 B', 'G-14', 4), B('g02', 'Bina Rai', 'बिना राई', 'Class 8 A', 'G-15', 3),
  B('g03', 'Mina Thapa', 'मिना थापा', 'Class 8 A', 'G-16', 1), B('g04', 'Junu Magar', 'जुनु मगर', 'Class 8 B', 'G-16', 2), B('g05', 'Isha Karki', 'इशा कार्की', 'Class 8 B', 'G-16', 3),
  B('g06', 'Deepa Lama', 'दीपा लामा', 'Class 9 A', 'G-21', 1), B('g07', 'Chandra Tamang', 'चन्द्रा तामाङ', 'Class 9 A', 'G-21', 2), B('g08', 'Nirmala Shah', 'निर्मला साह', 'Class 9 B', 'G-21', 3), B('g09', 'Kopila Limbu', 'कोपिला लिम्बु', 'Class 9 B', 'G-21', 4),
  B('g10', 'Rupa Sherpa', 'रूपा शेर्पा', 'Class 9 A', 'G-22', 1), B('g11', 'Hira Gurung', 'हीरा गुरुङ', 'Class 9 B', 'G-22', 2), B('g12', 'Tika Rai', 'टीका राई', 'Class 9 B', 'G-22', 3),
  B('g13', 'Uma Thapa', 'उमा थापा', 'Class 10 A', 'G-23', 1), B('g14', 'Bimala Rana', 'बिमला राना', 'Class 10 A', 'G-23', 2), B('g15', 'Shanti Poudel', 'शान्ति पौडेल', 'Class 10 B', 'G-23', 3), B('g16', 'Durga Bista', 'दुर्गा बिष्ट', 'Class 10 B', 'G-23', 4),
  B('g17', 'Sujata Pun', 'सुजाता पुन', 'Class 10 A', 'G-24', 1), B('g18', 'Gita Shahi', 'गीता शाही', 'Class 10 A', 'G-24', 2), B('g19', 'Laxmi Oli', 'लक्ष्मी ओली', 'Class 10 B', 'G-24', 3), B('g20', 'Asha Malla', 'आशा मल्ल', 'Class 10 B', 'G-24', 4),
]
const GIRLS_ROOMS = ['G-11', 'G-12', 'G-13', 'G-14', 'G-15', 'G-16', 'G-21', 'G-22', 'G-23', 'G-24'] as const
/** A bed the design marks out of use ("window, till 10 Poush"). The contract has no bed-level out-of-use, only room status. */
export const OUT_OF_USE_BEDS: ReadonlySet<string> = new Set(['G-15 4'])
/** The class range each room is for (the design's room rule line); not in the contract. */
export const ROOM_RULE: Readonly<Record<string, readonly [number, number]>> = { 'G-11': [8, 10], 'G-12': [6, 8], 'G-13': [9, 10], 'G-14': [6, 6], 'G-15': [8, 8], 'G-16': [8, 8], 'G-21': [9, 9], 'G-22': [9, 9], 'G-23': [10, 10], 'G-24': [10, 10] }


// ---------------------------------------------------------------------------
// the buses
// ---------------------------------------------------------------------------

const STOP_ID = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)
const hhmm = (mins: number) => `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`

interface StopSpec {
  name: string
  am: string
  pm: string
  kids?: string[]
}
interface BusSpec {
  key: string
  label: string
  routeName: string
  plate?: string
  seats: number
  driverKey?: string
  riders: number
  /** Where the bus is now on its morning trip (stops passed, 2.5 = between 3 and 4); absent: no trip running. */
  position?: number
  stops?: StopSpec[]
}

/** Bus 2 · Gajuri: every stop and rider is named in the design (route-detail). */
const BUS2_KIDS = {
  park: ['Sujan', 'Puja', 'Roshan'],
  mahadevbesi: ['Asmi', 'Dipesh', 'Manisha', 'Sneha', 'Bipin', 'Kriti'],
  bazaar: ['Aarav', 'Sanjana', 'Prabin', 'Anusha', 'Rohit'],
  thopal: ['Bibek', 'Sabina', 'Ujjwal', 'Shreya', 'Kushal', 'Nirjala', 'Pranav'],
  dhunibesi: ['Nisha', 'Ritika', 'Aayan', 'Samir', 'Anvi', 'Pratima', 'Sita', 'Hari'],
}
const BUS2_STOPS: StopSpec[] = [
  { name: 'Gajuri bus park', am: '06:45', pm: '16:45', kids: BUS2_KIDS.park },
  { name: 'Mahadevbesi', am: '06:58', pm: '16:33', kids: BUS2_KIDS.mahadevbesi },
  { name: 'Gajuri bazaar', am: '07:12', pm: '16:12', kids: BUS2_KIDS.bazaar },
  { name: 'Thopal', am: '07:21', pm: '16:21', kids: BUS2_KIDS.thopal },
  { name: 'Dhunibesi', am: '07:30', pm: '16:04', kids: BUS2_KIDS.dhunibesi },
  { name: 'School', am: '07:44', pm: '15:50' },
]

/** Stops the design does not name are numbered, never invented. */
function plainStops(first: string, n: number, named: string[] = []): StopSpec[] {
  const out: StopSpec[] = []
  for (let i = 0; i < n - 1; i += 1) {
    const am = 6 * 60 + 20 + i * 14
    out.push({ name: i === 0 ? first : (named[i - 1] ?? `${first} stop ${i + 1}`), am: hhmm(am), pm: hhmm(16 * 60 + 40 - i * 13) })
  }
  out.push({ name: 'School', am: hhmm(7 * 60 + 40), pm: '15:50' })
  return out
}

const DEFAULT_BUSES: BusSpec[] = [
  { key: 'bus1', label: 'Bus 1', routeName: 'Dhading Besi', plate: 'Ba 2 Kha 3108', seats: 44, driverKey: 's20', riders: 44, position: 3.5, stops: plainStops('Dhading Besi', 6, ['Bhimdhunga', 'Nilkantha']) },
  { key: 'bus2', label: 'Bus 2', routeName: 'Gajuri', plate: 'Ba 2 Kha 4417', seats: 32, driverKey: 's16', riders: 29, position: 2, stops: BUS2_STOPS },
  { key: 'bus3', label: 'Bus 3', routeName: 'Khahare', plate: 'Ba 3 Kha 2290', seats: 41, riders: 41, stops: plainStops('Khahare', 5) },
]
const BIG_BUS_ROWS: Array<[string, string, number, number]> = [
  ['Benighat', 'Bus 4', 38, 7], ['Malekhu', 'Bus 5', 40, 7], ['Galchhi', 'Bus 6', 42, 7], ['Baireni', 'Bus 7', 44, 7], ['Thakre', 'Bus 8', 36, 7],
  ['Sunaulo bazaar', 'Bus 9', 40, 7], ['Kalleri', 'Bus 10', 35, 6], ['Archale', 'Bus 11', 37, 7], ['Pida', 'Bus 12', 44, 7], ['Majhitar', 'Bus 13', 30, 7], ['Bhaise', 'Bus 14', 28, 6],
]

// ---------------------------------------------------------------------------
// the dataset
// ---------------------------------------------------------------------------

export interface PeopleSpec {
  /** Staff on the roster. 48 is the design's school; 160 its "big". */
  staff?: number
  /** Roster keys away today besides the three the design names (s04, s07, s22). */
  extraAway?: string[]
  /** Roster keys the register has no entry for yet. */
  unmarked?: string[]
  /** Roster keys marked late today. */
  late?: string[]
  hostels?: 'default' | 'big' | 'none'
  buses?: 'default' | 'big' | 'none'
}

export interface SectionLite {
  sectionId: string
  courseName: string
  sectionNumber: string
  gradeLevel: string
  primaryTeacherId: string
  currentEnrollment: number
}

export interface AcademicYearLite {
  yearId: string
  schoolId: string
  name: string
  startDate: string
  endDate: string
  isCurrent: boolean
  status: 'planning' | 'active' | 'completed' | 'archived'
}

export interface PeopleHostel {
  residence: ResidenceResponseDto
  rooms: ResidenceRoomResponseDto[]
  occupancy: ResidenceOccupancyResponseDto
  residencies: ResidencyResponseDto[]
  /** Every roll call the school has, by `${date}|${session}` then mode. */
  rollCalls: { partial: RollCallSheetResponseDto; missing: RollCallSheetResponseDto; done: RollCallSheetResponseDto; none: RollCallSheetResponseDto }
}

export interface PeopleBus {
  vehicle: TransportVehicleResponseDto
  route: TransportRouteResponseDto
  riders: TransportRiderDto[]
  /** The trip on the road now, morning and afternoon; absent when none runs. */
  morningTrip?: TripViewDto
  afternoonTrip?: TripViewDto
  stopLandmarks: Record<string, string>
}

export interface PeopleSchool {
  ids: typeof PEOPLE_IDS
  today: string
  now: string
  schoolName: string
  /** The design's names, Devanagari included, by roster key; the contract carries no Devanagari. */
  designPeople: DesignPerson[]
  staffIds: Record<string, string>
  staff: StaffResponseDto[]
  departments: DepartmentResponseDto[]
  users: UserListItemDto[]
  /** The presence read: who was last on EdForge when (the design's last-seen table, relative to now). */
  presence: Array<{ userId: string; lastSeenAt: string }>
  /** Staff keys with no sign-in who do not need one (drivers, helpers, the office assistant): the contract cannot say so. */
  worksWithoutLogin: string[]
  sections: SectionLite[]
  academicYear: AcademicYearLite
  /** Days closed in the window the calendar is read for, by ISO date. */
  closures: Record<string, string>
  windowFrom: string
  windowTo: string
  /** Today's register as saved so far, and the days of Mangsir. */
  attendanceToday: StaffAttendanceDayDto
  attendanceSaved: StaffAttendanceDayDto
  attendanceMonth: StaffAttendanceDayDto[]
  summary: StaffSummaryDto
  leave: LeaveRequestResponseDto[]
  /** Sita Adhikari's own request waiting (my-leave); kept out of `leave` so the board shows the design's 3 waiting. */
  ownLeaveAsk?: LeaveRequestResponseDto
  audit: PeopleAuditEventDto[]
  hostels: PeopleHostel[]
  residentialLeaves: ResidentialLeaveResponseDto[]
  rollCallAlerts: RollCallAlertsResponseDto
  buses: PeopleBus[]
  assignments: TransportAssignmentResponseDto[]
  /** Student ids by the design's first name (Aarav, Anvi, ...), and by boarder key (b05, ...). */
  studentIds: Record<string, string>
  /** Counts the design states in words, derived once here. */
  figures: PeopleFigures
}

export interface PeopleFigures {
  staff: number
  inToday: number
  away: number
  unmarked: number
  late: number
  beds: number
  bedsTaken: number
  bedsOutOfUse: number
  boarders: number
  outOnPass: number
  buses: number
  riders: number
}

const ROLE_MAP: Record<DesignRole, StaffResponseDto['role']> = {
  Principal: 'principal', VicePrincipal: 'vice_principal', Teacher: 'teacher', Accountant: 'admin_staff', Counselor: 'counselor',
  Nurse: 'nurse', Librarian: 'librarian', Staff: 'support_staff', Warden: 'support_staff', Driver: 'support_staff', Caretaker: 'support_staff',
}
/** The roles a sign-in can hold; wardens, drivers, caretakers and librarians hold plain Staff. */
const LOGIN_ROLE: Record<DesignRole, 'Principal' | 'VicePrincipal' | 'Teacher' | 'Accountant' | 'Staff' | 'Counselor' | 'Nurse'> = {
  Principal: 'Principal', VicePrincipal: 'VicePrincipal', Teacher: 'Teacher', Accountant: 'Accountant', Counselor: 'Counselor', Nurse: 'Nurse',
  Librarian: 'Staff', Staff: 'Staff', Warden: 'Staff', Driver: 'Staff', Caretaker: 'Staff',
}

/** When each person was last on EdForge, from the design's "last seen" (now is 9:40 AM). */
type Seen = ['now', string] | ['min', number] | ['hr', number] | ['morning', string] | ['night', string] | ['yday', string] | ['since', number] | ['never'] | ['na']
const SEEN: Record<string, Seen> = {
  s01: ['now', '07:30'], s02: ['now', '08:05'], s03: ['now', '07:52'], s04: ['since', 28], s05: ['min', 12], s06: ['min', 34], s07: ['yday', '18:15'], s08: ['now', '09:02'],
  s09: ['morning', '08:10'], s10: ['now', '09:24'], s11: ['hr', 1], s12: ['now', '08:40'], s13: ['min', 3], s14: ['na'], s15: ['night', '21:42'], s16: ['na'],
  s17: ['now', '08:58'], s18: ['morning', '06:20'], s19: ['min', 21], s20: ['na'], s21: ['never'], s22: ['never'], s23: ['now', '09:31'], s24: ['yday', '20:50'],
}
function seenOf(key: string): Seen {
  return SEEN[key] ?? ['min', 40 + (parseInt(key.slice(1), 10) % 50)]
}
function lastSeenAt(seen: Seen): string | undefined {
  switch (seen[0]) {
    case 'now': return nepal(PEOPLE_TODAY, seen[1])
    case 'min': return new Date(Date.parse(PEOPLE_NOW) - seen[1] * 60_000).toISOString()
    case 'hr': return new Date(Date.parse(PEOPLE_NOW) - seen[1] * 3_600_000).toISOString()
    case 'morning': return nepal(PEOPLE_TODAY, seen[1])
    case 'night': return nepal(addDays(PEOPLE_TODAY, -1), seen[1])
    case 'yday': return nepal(addDays(PEOPLE_TODAY, -1), seen[1])
    case 'since': return nepal(mangsir(seen[1]), '10:00')
    default: return undefined
  }
}

function splitName(full: string): { firstName: string; middleName?: string; lastSurname: string } {
  const w = full.split(' ')
  if (w.length === 1) return { firstName: w[0], lastSurname: w[0] }
  return { firstName: w[0], ...(w.length > 2 && { middleName: w.slice(1, -1).join(' ') }), lastSurname: w[w.length - 1] }
}
const emailOf = (full: string, i: number): string => `${full.toLowerCase().replace(/[^a-z ]/g, '').split(' ').filter(Boolean).join('.')}${i > 47 ? i : ''}@janata.example.test`
const phoneOf = (i: number): string => `98${String(51000000 + i * 137).padStart(8, '0')}`

const SEED_AT = '2026-04-14T06:00:00.000Z'
const SEED_ADMIN_ID = uuid(NS.user, 900)

/** Leave as the design's Poush fixture has it (kit.LEAVE), keyed by roster key. */
interface LeaveSeed { who: string; from: number; to: number; type: LeaveType; label: string; status: LeaveStatus; duration?: LeaveRequestResponseDto['durationType']; asked?: number; reason?: string }
const POUSH_LEAVE: LeaveSeed[] = [
  { who: 's04', from: 1, to: 3, type: 'professional_development', label: 'Training', status: 'approved', reason: 'Training in Kathmandu' },
  { who: 's07', from: 1, to: 1, type: 'sick', label: 'Sick', status: 'approved' },
  { who: 's22', from: 1, to: 1, type: 'personal', label: 'Personal · morning', status: 'approved', duration: 'half_day_am' },
  { who: 's05', from: 3, to: 5, type: 'personal', label: 'Personal', status: 'pending', asked: 2, reason: 'My sister’s wedding in Pokhara. I travel on Friday morning.' },
  { who: 's12', from: 8, to: 12, type: 'annual', label: 'Annual', status: 'pending', asked: 1 },
  { who: 's23', from: 9, to: 9, type: 'personal', label: 'Personal', status: 'pending', asked: 0 },
  { who: 's17', from: 6, to: 7, type: 'personal', label: 'Personal', status: 'approved' },
  { who: 's11', from: 16, to: 18, type: 'professional_development', label: 'Training', status: 'approved' },
  { who: 's09', from: 22, to: 26, type: 'maternity', label: 'Maternity', status: 'approved' },
]
/** Extra leave a "big" day needs: who is also away today. */
const BIG_AWAY: Array<{ who: string; to: number; type: LeaveType; label: string }> = [
  { who: 's10', to: 2, type: 'personal', label: 'Personal leave' },
  { who: 's19', to: 3, type: 'professional_development', label: 'Training' },
  { who: 's13', to: 5, type: 'annual', label: 'Annual leave' },
  { who: 's09', to: 1, type: 'sick', label: 'Sick leave' },
]

export function buildPeopleSchool(spec: PeopleSpec = {}): PeopleSchool {
  const total = spec.staff ?? 48
  const design = designStaff(total)
  const staffIds: Record<string, string> = {}
  design.forEach((p, i) => { staffIds[p.key] = uuid(NS.staff, i + 1) })
  const sid = (key: string) => staffIds[key]

  // ---- who is away, late and unmarked today ----
  const big = total > 48
  const baseAway = ['s04', 's07', 's22']
  const fillerAway = (n: number) => design.filter((p) => p.key.startsWith('x')).slice(0, n).map((p) => p.key)
  const awayExtra = spec.extraAway ?? (total === 160 ? BIG_AWAY.map((a) => a.who) : big ? fillerAway(Math.max(0, Math.round(total * 0.044) - 3)) : [])
  const away = total === 0 ? [] : [...baseAway.filter((k) => design.some((p) => p.key === k)), ...awayExtra]
  const unmarked = spec.unmarked ?? (total === 160 ? ['x3', 'x40', 'x77', 'x101'] : big ? design.filter((p) => p.key.startsWith('x')).slice(3, 7).map((p) => p.key) : design.some((p) => p.key === 's14') ? ['s14'] : [])
  const late = spec.late ?? (big ? [] : design.some((p) => p.key === 's10') ? ['s10'] : [])

  // ---- departments ----
  const departments: DepartmentResponseDto[] = DEPARTMENTS.map(([name, code], i) => ({
    departmentId: uuid(NS.dept, i + 1), schoolId: PEOPLE_IDS.schoolId, code, name, isActive: true,
    teacherCount: design.filter((p) => p.dept === name && p.role === 'Teacher').length,
    createdAt: SEED_AT, updatedAt: SEED_AT,
  }))
  const deptId = (name: string) => departments.find((d) => d.name === name)?.departmentId

  // ---- sections: one per class label a teacher takes ----
  const sections: SectionLite[] = []
  const hiredOn = (p: DesignPerson) => (p.isNew ? mangsir(1) : bsToGregorian(p.since ?? 2075, 1, 1))
  design.forEach((p) => {
    for (const label of (p.classes ?? '').split(',').map((s) => s.trim()).filter(Boolean)) {
      const m = /^(\d+|UKG|LKG|Nursery)\s*([A-Z])?$/.exec(label)
      sections.push({
        sectionId: uuid(NS.section, sections.length + 1), courseName: p.job.includes('·') ? p.job.split('· ')[1] : p.job,
        sectionNumber: m?.[2] ?? 'A', gradeLevel: m?.[1] ?? label, primaryTeacherId: sid(p.key), currentEnrollment: 30,
      })
    }
  })

  // ---- staff ----
  const staff: StaffResponseDto[] = design.map((p, i) => {
    const seen = seenOf(p.key)
    const hasLogin = seen[0] !== 'never' && seen[0] !== 'na'
    const nm = splitName(p.en)
    const hire = hiredOn(p)
    return {
      staffId: sid(p.key), staffUniqueId: `JS${String(1000 + i)}`, tenantId: PEOPLE_IDS.tenantId,
      ...(hasLogin && { userId: uuid(NS.user, i + 1) }),
      ...nm, email: emailOf(p.en, i), phone: phoneOf(i),
      primarySchoolId: PEOPLE_IDS.schoolId, primarySchoolName: SCHOOL_NAME,
      schoolAssignments: [{ schoolId: PEOPLE_IDS.schoolId, schoolName: SCHOOL_NAME, role: ROLE_MAP[p.role], departmentId: deptId(p.dept), departmentName: p.dept, isPrimary: true, beginDate: hire, positionTitle: p.job }],
      role: ROLE_MAP[p.role], employmentType: 'full_time', employmentStatus: 'active', hireDate: hire,
      departmentId: deptId(p.dept), departmentName: p.dept, title: p.job, status: 'active',
      accessStatus: hasLogin ? 'active' : 'none',
      ...(p.key === 's03' && { emergencyContacts: [{ name: 'Krishna Adhikari', relationship: 'Husband', phone: '+9779841000330' }] }),
      createdAt: SEED_AT, updatedAt: SEED_AT,
    }
  })
  const presenceFor = (key: string) => (seenOf(key)[0] === 'now' ? new Date(Date.parse(PEOPLE_NOW) - 60_000).toISOString() : lastSeenAt(seenOf(key)))
  const presence = design.flatMap((p, i) => (staff[i].userId && presenceFor(p.key) ? [{ userId: staff[i].userId!, lastSeenAt: presenceFor(p.key)! }] : []))
  const worksWithoutLogin = design.filter((p) => seenOf(p.key)[0] === 'na').map((p) => p.key)

  // ---- sign-ins (GET /users) ----
  const users: UserListItemDto[] = [
    { userId: SEED_ADMIN_ID, email: 'asha.thapa@janata.example.test', firstName: 'Asha', lastName: 'Thapa', globalRole: 'TenantAdmin', status: 'active', accountStatus: 'active', createdAt: SEED_AT, updatedAt: SEED_AT, schoolRoles: [] },
    ...design.flatMap((p, i): UserListItemDto[] => {
      const st = staff[i]
      if (!st.userId) return []
      const seenAt = lastSeenAt(seenOf(p.key))
      return [{
        userId: st.userId, staffId: st.staffId, email: st.email, firstName: st.firstName, lastName: st.lastSurname, ...(st.middleName && { middleName: st.middleName }),
        globalRole: 'TenantUser', status: 'active', accountStatus: 'active', ...(seenAt && { lastLoginAt: seenAt, lastInvitedAt: SEED_AT }),
        createdAt: SEED_AT, updatedAt: SEED_AT, schoolRoles: [{ schoolId: PEOPLE_IDS.schoolId, roles: [LOGIN_ROLE[p.role]] }],
      }]
    }),
  ]

  // ---- calendar ----
  const windowFrom = mangsir(1)
  const windowTo = bsToGregorian(2083, 10, 29)
  const closures: Record<string, string> = {}
  for (let d = windowFrom; d <= windowTo; d = addDays(d, 1)) {
    if (d in HOLIDAYS) closures[d] = HOLIDAYS[d]
    else if (weekdayOf(d) === 6) closures[d] = 'Saturday'
  }

  // ---- leave ----
  let leaveN = 0
  const leaveRow = (key: string, type: LeaveType, from: string, to: string, status: LeaveStatus, o: { duration?: LeaveRequestResponseDto['durationType']; asked?: number; reason?: string; approvedBy?: string; substitute?: string; coverageNotes?: string } = {}): LeaveRequestResponseDto => {
    const dur = o.duration ?? 'full_day'
    const days = schoolDaysBetween(from, to)
    const askedOn = o.asked !== undefined ? addDays(PEOPLE_TODAY, -o.asked) : addDays(from, -7)
    const p = design.find((x) => x.key === key)!
    const principal = sid('s01')
    const subst = o.substitute ? design.find((x) => x.key === o.substitute) : undefined
    leaveN += 1
    return {
      leaveId: uuid(NS.leave, leaveN), staffId: sid(key), staffName: p.en, tenantId: PEOPLE_IDS.tenantId, schoolId: PEOPLE_IDS.schoolId, schoolName: SCHOOL_NAME,
      leaveType: type, startDate: from, endDate: to, durationType: dur, totalDays: dur === 'full_day' ? days : days * 0.5,
      ...(o.reason && { reason: o.reason }), status,
      ...(status !== 'pending' && { approvedBy: o.approvedBy ?? principal, approvedByName: design.find((x) => sid(x.key) === (o.approvedBy ?? principal))?.en, approvedAt: at(askedOn, '06:00') }),
      ...(subst && { substituteStaffId: sid(subst.key), substituteStaffName: subst.en }),
      ...(o.coverageNotes && { coverageNotes: o.coverageNotes }),
      createdAt: at(askedOn, '05:00'), updatedAt: at(askedOn, '06:00'),
    }
  }
  const leave: LeaveRequestResponseDto[] = []
  let ownLeaveAsk: LeaveRequestResponseDto | undefined
  const known = (key: string) => design.some((p) => p.key === key)
  for (const s of POUSH_LEAVE) {
    if (!known(s.who)) continue
    leave.push(leaveRow(s.who, s.type, poush(s.from), poush(s.to), s.status, { duration: s.duration, asked: s.asked, reason: s.reason ?? undefined }))
  }
  // Cover: the leave records carry one substitute each; the design's per-class cover is not in the contract.
  const coverOf: Record<string, string> = { s07: 's23', s04: 's17', s12: 's17', s05: 's07' }
  for (const l of leave) {
    const who = design.find((p) => sid(p.key) === l.staffId)!
    const sub = coverOf[who.key]
    if (sub && known(sub)) { l.substituteStaffId = sid(sub); l.substituteStaffName = design.find((p) => p.key === sub)!.en }
  }
  const s05Ask = leave.find((l) => l.staffId === sid('s05') && l.status === 'pending')
  if (s05Ask) s05Ask.coverageNotes = 'Fri 3 Poush, periods 2 and 4: Sunita Magar. Sun 5 Poush, period 3: Kiran Limbu.'
  if (known('s05')) {
    leave.push(leaveRow('s05', 'annual', bsToGregorian(2083, 7, 4), bsToGregorian(2083, 7, 4), 'completed'))
    leave.push(leaveRow('s05', 'personal', mangsir(10), mangsir(11), 'completed'))
  }
  if (known('s03')) {
    leave.push(leaveRow('s03', 'annual', bsToGregorian(2083, 7, 2), bsToGregorian(2083, 7, 5), 'completed', { reason: 'Tihar' }))
    leave.push(leaveRow('s03', 'personal', mangsir(22), mangsir(24), 'completed'))
    leave.push(leaveRow('s03', 'annual', bsToGregorian(2083, 10, 12), bsToGregorian(2083, 10, 14), 'approved'))
    // The design asks for Friday 10 Poush, which is Christmas Day and closed (counts 0 days); built as Sunday 12 Poush.
    ownLeaveAsk = leaveRow('s03', 'personal', poush(12), poush(12), 'pending', { asked: 0 })
  }
  if (known('s06')) leave.push(leaveRow('s06', 'sick', PEOPLE_TODAY, PEOPLE_TODAY, 'cancelled'))
  if (total === 160) {
    for (const a of BIG_AWAY) leave.push(leaveRow(a.who, a.type, PEOPLE_TODAY, poush(a.to), 'approved'))
  } else if (big) {
    for (const key of awayExtra) leave.push(leaveRow(key, 'sick', PEOPLE_TODAY, PEOPLE_TODAY, 'approved'))
  }
  // A "no cover" request: the design's decide-leave "no-cover" state has no substitute for any class.
  // (Pending requests never carry one in the base data.)

  // ---- attendance ----
  const awayLeave = (key: string) => leave.find((l) => sid(key) === l.staffId && l.status === 'approved' && l.startDate <= PEOPLE_TODAY && l.endDate >= PEOPLE_TODAY)
  const entryFor = (key: string): StaffAttendanceEntryDto => {
    const a = awayLeave(key)
    if (a) return a.durationType === 'half_day_am' ? { staffId: sid(key), status: 'half_day', checkIn: '13:00', note: 'Morning off · in from 1:00 PM' } : { staffId: sid(key), status: 'on_leave' }
    if (late.includes(key)) return { staffId: sid(key), status: 'late', checkIn: '09:20' }
    return { staffId: sid(key), status: 'present' }
  }
  const markedBy = uuid(NS.user, 1)
  const day = (date: string, entries: StaffAttendanceEntryDto[], version: number, time: string): StaffAttendanceDayDto => ({
    schoolId: PEOPLE_IDS.schoolId, date, entries, markedBy, markedByName: design[0]?.en ?? '', markedAt: nepal(date, time), version,
  })
  const attendanceToday = day(PEOPLE_TODAY, design.filter((p) => !unmarked.includes(p.key)).map((p) => entryFor(p.key)), 1, '09:30')
  const attendanceSaved = day(PEOPLE_TODAY, design.map((p) => entryFor(p.key)), 2, '09:42')
  const attendanceMonth: StaffAttendanceDayDto[] = []
  const pattern: Record<string, Record<number, StaffAttendanceStatus>> = {
    s10: { 2: 'late', 9: 'late', 16: 'late', 23: 'late' }, s14: { 13: 'absent', 20: 'late' }, s04: { 27: 'on_leave', 28: 'on_leave' },
    s07: { 7: 'on_leave' }, s12: { 15: 'on_leave', 16: 'on_leave', 17: 'on_leave' }, s17: { 8: 'on_leave', 9: 'on_leave' }, s20: { 22: 'absent' },
  }
  for (let d = 1; d <= 29; d += 1) {
    const date = mangsir(d)
    if (!isSchoolDay(date)) continue
    attendanceMonth.push(day(date, design.map((p) => {
      const status = pattern[p.key]?.[d] ?? 'present'
      return { staffId: sid(p.key), status, ...(status === 'late' && { checkIn: '09:20' }) }
    }), 1, '10:00'))
  }

  // ---- summary ----
  const noLogin = staff.filter((s) => s.accessStatus === 'none').length
  const summary: StaffSummaryDto = {
    schoolId: PEOPLE_IDS.schoolId, total: staff.length,
    byEmploymentStatus: { active: staff.length, on_leave: 0, suspended: 0, terminated: 0, retired: 0, resigned: 0 },
    byEmploymentType: { full_time: staff.length, part_time: 0, contract: 0, temporary: 0, volunteer: 0 },
    byAccessStatus: { none: noLogin, invited: 0, active: staff.length - noLogin, disabled: 0 },
    byAccessStatusScope: 'on_staff', awayToday: away.length, notSignedInToday: unmarked.length,
  }

  // ---- audit ----
  const audit: PeopleAuditEventDto[] = design.some((p) => p.key === 's21') ? [
    { auditId: uuid(NS.audit, 1), occurredAt: nepal(addDays(PEOPLE_TODAY, -2), '11:15'), action: 'staff.created', actor: { userId: SEED_ADMIN_ID, kind: 'user' }, target: { type: 'STAFF', id: sid('s21') }, subject: { staffId: sid('s21'), schoolId: PEOPLE_IDS.schoolId } },
    { auditId: uuid(NS.audit, 2), occurredAt: nepal(addDays(PEOPLE_TODAY, -1), '14:30'), action: 'staff.updated', actor: { userId: SEED_ADMIN_ID, kind: 'user' }, target: { type: 'STAFF', id: sid('s05') }, subject: { staffId: sid('s05'), schoolId: PEOPLE_IDS.schoolId } },
  ] : []

  const academicYear: AcademicYearLite = { yearId: PEOPLE_IDS.academicYearId, schoolId: PEOPLE_IDS.schoolId, name: '2083', startDate: bsToGregorian(2083, 1, 1), endDate: bsToGregorian(2083, 12, 30), isCurrent: true, status: 'active' }

  // ---- hostels ----
  const studentIds: Record<string, string> = {}
  let studentN = 0
  const studentId = (key: string) => (studentIds[key] ??= uuid(NS.student, (studentN += 1)))
  const hostels = spec.hostels === 'none' ? [] : buildHostels(spec.hostels ?? 'default', studentId, sid, design)
  const residentialLeaves: ResidentialLeaveResponseDto[] = hostels.length ? buildResidentialLeaves(hostels[0], studentId) : []
  for (const h of hostels.slice(0, 1)) fillRollCalls(h, residentialLeaves)
  const rollCallAlerts: RollCallAlertsResponseDto = { date: PEOPLE_TODAY, session: 'evening', absent: [], notTaken: hostels.slice(1).map((h) => ({ residenceId: h.residence.residenceId, residenceName: h.residence.name, residents: h.residence.occupied })) }

  // ---- buses ----
  const { buses, assignments } = spec.buses === 'none' ? { buses: [] as PeopleBus[], assignments: [] as TransportAssignmentResponseDto[] } : buildBuses(spec.buses ?? 'default', studentId, sid, design)

  const beds = hostels.reduce((n, h) => n + h.residence.beds, 0)
  const bedsOutOfUse = hostels.length ? [...OUT_OF_USE_BEDS].length : 0
  const taken = hostels.reduce((n, h) => n + h.residence.occupied, 0)
  const figures: PeopleFigures = {
    staff: staff.length, inToday: staff.length - away.length - unmarked.length, away: away.length, unmarked: unmarked.length, late: late.length,
    beds, bedsTaken: taken, bedsOutOfUse, boarders: taken, outOnPass: residentialLeaves.filter((l) => l.status === 'out').length,
    buses: buses.length, riders: buses.reduce((n, b) => n + b.riders.length, 0),
  }

  return {
    ids: PEOPLE_IDS, today: PEOPLE_TODAY, now: PEOPLE_NOW, schoolName: SCHOOL_NAME, designPeople: design, staffIds, staff, departments, users, presence, worksWithoutLogin,
    sections, academicYear, closures, windowFrom, windowTo, attendanceToday, attendanceSaved, attendanceMonth, summary, leave, ownLeaveAsk, audit,
    hostels, residentialLeaves, rollCallAlerts, buses, assignments, studentIds, figures,
  }
}

// ---------------------------------------------------------------------------
// hostel builder
// ---------------------------------------------------------------------------

interface HostelSpec { name: string; gender: 'female' | 'male'; rooms: number; used: number; warden?: string; design?: boolean }
const DEFAULT_HOSTELS: HostelSpec[] = [
  { name: 'Girls’ hostel', gender: 'female', rooms: 10, used: 36, warden: 's15', design: true },
  { name: 'Boys’ hostel', gender: 'male', rooms: 8, used: 28, warden: 's18' },
]
const BIG_HOSTELS: HostelSpec[] = [
  { name: 'Girls’ hostel', gender: 'female', rooms: 28, used: 112, warden: 's15' },
  { name: 'Boys’ hostel', gender: 'male', rooms: 8, used: 28, warden: 's18' },
  { name: 'Junior girls', gender: 'female', rooms: 15, used: 58, warden: 's19' },
  { name: 'Junior boys', gender: 'male', rooms: 15, used: 55, warden: 's13' },
  { name: 'Senior girls', gender: 'female', rooms: 16, used: 60, warden: 's24' },
  { name: 'Senior boys', gender: 'male', rooms: 16, used: 63, warden: 's10' },
]

function buildHostels(kind: 'default' | 'big', studentId: (k: string) => string, sid: (k: string) => string, design: DesignPerson[]): PeopleHostel[] {
  const specs = kind === 'big' ? BIG_HOSTELS : DEFAULT_HOSTELS
  return specs.map((h, hi) => {
    const residenceId = uuid(NS.residence, hi + 1)
    const rooms: ResidenceRoomResponseDto[] = []
    const residencies: ResidencyResponseDto[] = []
    let n = 0
    const wardenIds = h.warden && design.some((p) => p.key === h.warden) ? [sid(h.warden)] : []
    const isGirlsDesign = hi === 0
    const roomNames = isGirlsDesign && h.rooms === 10 ? [...GIRLS_ROOMS] : Array.from({ length: h.rooms }, (_, r) => `${h.gender === 'female' ? 'G' : 'B'}${hi}-${r + 1}`)
    let remaining = h.used
    roomNames.forEach((roomName, ri) => {
      const roomId = uuid(NS.room, hi * 1000 + ri + 1)
      const beds: ResidenceRoomResponseDto['beds'] = []
      for (let bed = 1; bed <= 4; bed += 1) {
        let occupant: { key: string; name?: string; cls?: string } | undefined
        if (isGirlsDesign && h.rooms === 10) {
          const g = GIRLS_HOSTEL.find((x) => x.room === roomName && x.bed === bed)
          if (g) occupant = { key: g.key, name: g.en, cls: g.class }
        } else if (remaining > 0) {
          occupant = { key: `h${hi}-${roomName}-${bed}` }
          remaining -= 1
        }
        if (!occupant) { beds.push({ bed: String(bed) }); continue }
        n += 1
        const sidv = studentId(occupant.key)
        const residencyId = uuid(NS.residency, hi * 10000 + n)
        const leavesAfterSee = occupant.cls?.startsWith('Class 10')
        residencies.push({
          residencyId, schoolId: PEOPLE_IDS.schoolId, studentId: sidv, residenceId, roomId, bed: String(bed), startDate: bsToGregorian(2083, 1, 15),
          ...(leavesAfterSee && { endDate: bsToGregorian(2084, 1, 1) }), status: 'active', createdAt: SEED_AT, updatedAt: SEED_AT,
        })
        beds.push({ bed: String(bed), residencyId, studentId: sidv, ...(occupant.name && { studentName: occupant.name }) })
      }
      rooms.push({ roomId, residenceId, name: roomName, status: 'available', beds })
    })
    const residence: ResidenceResponseDto = {
      residenceId, schoolId: PEOPLE_IDS.schoolId, name: h.name, restrictedTo: [h.gender], isActive: true, ...(wardenIds.length && { wardenStaffIds: wardenIds }),
      rooms: rooms.length, beds: rooms.reduce((s, r) => s + r.beds.length, 0), occupied: residencies.length, createdAt: SEED_AT, updatedAt: SEED_AT,
    }
    const emptySheet = (mode: 'partial' | 'missing' | 'done' | 'none'): RollCallSheetResponseDto => ({
      schoolId: PEOPLE_IDS.schoolId, residenceId, date: PEOPLE_TODAY, session: 'evening', version: mode === 'none' ? 0 : 1,
      residents: [], counts: { residents: 0, onLeave: 0, present: 0, late: 0, excused: 0, absent: 0, unmarked: 0 },
    })
    return {
      residence, rooms, occupancy: { residence, rooms }, residencies,
      rollCalls: { partial: emptySheet('partial'), missing: emptySheet('missing'), done: emptySheet('done'), none: emptySheet('none') },
    }
  })
}

function buildResidentialLeaves(h: PeopleHostel, studentId: (k: string) => string): ResidentialLeaveResponseDto[] {
  if (h.rooms.length !== 10) {
    // A scaled-up girls' hostel has no named boarders: three of them are out on a pass tonight.
    return h.residencies.slice(0, 3).map((r, i) => ({
      leaveId: uuid(NS.rleave, i + 1), schoolId: PEOPLE_IDS.schoolId, studentId: r.studentId, residencyId: r.residencyId, residenceId: r.residenceId, status: 'out' as const,
      reason: 'Home', destination: 'Home', expectedOut: nepal(PEOPLE_TODAY, '09:00'), expectedReturn: nepal(addDays(PEOPLE_TODAY, 2), '16:00'), actualOut: nepal(PEOPLE_TODAY, '09:10'),
      overdue: false, requestedBy: uuid(NS.user, 800 + i), createdAt: at(PEOPLE_TODAY, '00:00'), updatedAt: at(PEOPLE_TODAY, '00:00'),
    }))
  }
  const residencyOf = (key: string) => h.residencies.find((r) => r.studentId === studentId(key))!
  const girl = (key: string) => GIRLS_HOSTEL.find((g) => g.key === key)!
  const base = (n: number, key: string, status: ResidentialLeaveResponseDto['status'], o: Partial<ResidentialLeaveResponseDto>): ResidentialLeaveResponseDto => {
    const r = residencyOf(key)
    return {
      leaveId: uuid(NS.rleave, n), schoolId: PEOPLE_IDS.schoolId, studentId: r.studentId, studentName: girl(key).en, residencyId: r.residencyId, residenceId: r.residenceId,
      status, reason: '', expectedOut: '', expectedReturn: '', overdue: false, requestedBy: uuid(NS.user, 800 + n), createdAt: at(PEOPLE_TODAY, '00:00'), updatedAt: at(PEOPLE_TODAY, '00:00'), ...o,
    }
  }
  const t = (iso: string, time: string) => nepal(iso, time)
  const fri = poush(3)
  return [
    base(1, 'b05', 'requested', { reason: 'Her grandmother’s puja', destination: 'Gorkha', collectedBy: 'Dhan Bahadur Magar, uncle', expectedOut: t(fri, '14:00'), expectedReturn: t(poush(5), '16:00') }),
    base(2, 'b10', 'requested', { reason: 'Dentist', destination: 'Dhading Besi', expectedOut: t(poush(2), '10:00'), expectedReturn: t(poush(2), '13:00') }),
    base(3, 'b08', 'out', { reason: 'Visiting her aunt', destination: 'Kathmandu, with her aunt', expectedOut: t(PEOPLE_TODAY, '09:00'), expectedReturn: t(poush(2), '17:00'), actualOut: t(PEOPLE_TODAY, '09:20'), decidedBy: uuid(NS.user, 15), decidedAt: t(PEOPLE_TODAY, '07:00') }),
    base(4, 'b03', 'out', { reason: 'Home', destination: 'Home', expectedOut: t(PEOPLE_TODAY, '09:00'), expectedReturn: t(poush(5), '16:00'), actualOut: t(PEOPLE_TODAY, '09:10'), decidedBy: uuid(NS.user, 15), decidedAt: t(PEOPLE_TODAY, '07:00') }),
    // The design has her "was due back today, 5 PM" on the out-passes screen and "back tomorrow, 4 PM" on the overview; built as late back (overdue) since a pass out for the day is the one that can be late.
    base(5, 'b12', 'out', { reason: 'Home', destination: 'Home', expectedOut: t(addDays(PEOPLE_TODAY, -1), '09:00'), expectedReturn: t(PEOPLE_TODAY, '17:00'), actualOut: t(addDays(PEOPLE_TODAY, -1), '09:05'), overdue: true, decidedBy: uuid(NS.user, 15), decidedAt: t(addDays(PEOPLE_TODAY, -2), '18:00') }),
    base(6, 'b05', 'returned', { reason: 'Tihar', destination: 'Gorkha', collectedBy: 'Dhan Bahadur Magar, uncle', expectedOut: t(bsToGregorian(2083, 7, 2), '14:00'), expectedReturn: t(bsToGregorian(2083, 7, 5), '16:00'), actualOut: t(bsToGregorian(2083, 7, 2), '14:10'), actualReturn: t(bsToGregorian(2083, 7, 5), '15:40'), decidedBy: uuid(NS.user, 15), decidedAt: t(bsToGregorian(2083, 6, 30), '18:00') }),
  ]
}

/** Fill the girls' hostel's roll-call sheets from its residencies and out-passes. */
function fillRollCalls(h: PeopleHostel, leaves: ResidentialLeaveResponseDto[]): void {
  const sorted = [...h.residencies].sort((a, b) => {
    const ra = h.rooms.find((r) => r.roomId === a.roomId)!.name
    const rb = h.rooms.find((r) => r.roomId === b.roomId)!.name
    return ra < rb ? -1 : ra > rb ? 1 : Number(a.bed) - Number(b.bed)
  })
  const make = (mode: 'partial' | 'missing' | 'done' | 'none'): RollCallSheetResponseDto => {
    let counted = 0
    const residents: RollCallSheetResponseDto['residents'] = sorted.map((r) => {
      const room = h.rooms.find((x) => x.roomId === r.roomId)!
      const bedRow = room.beds.find((b) => b.bed === r.bed)
      const lv = leaves.find((l) => l.residencyId === r.residencyId && l.status === 'out')
      const base = { studentId: r.studentId, ...(bedRow?.studentName && { studentName: bedRow.studentName }), residencyId: r.residencyId, roomId: r.roomId, roomName: room.name, bed: r.bed }
      if (lv) return { ...base, leave: { leaveId: lv.leaveId, status: lv.status } }
      counted += 1
      let mark: 'present' | 'absent' | undefined
      if (mode === 'done' || mode === 'missing') mark = 'present'
      else if (mode === 'partial' && counted <= 24) mark = 'present'
      if (mode === 'missing' && bedRow?.studentName === 'Sabina Rai') mark = 'absent'
      return { ...base, ...(mark && { mark }) }
    })
    const onLeave = residents.filter((x) => x.leave).length
    const present = residents.filter((x) => x.mark === 'present').length
    const absent = residents.filter((x) => x.mark === 'absent').length
    const sheet: RollCallSheetResponseDto = {
      ...h.rollCalls[mode], version: mode === 'none' ? 0 : mode === 'done' ? 2 : 1, residents,
      counts: { residents: residents.length, onLeave, present, late: 0, excused: 0, absent, unmarked: residents.length - onLeave - present - absent },
    }
    if (mode === 'done') { sheet.takenBy = uuid(NS.user, 15); sheet.takenAt = nepal(PEOPLE_TODAY, '20:05') }
    return sheet
  }
  h.rollCalls = { partial: make('partial'), missing: make('missing'), done: make('done'), none: make('none') }
}

// ---------------------------------------------------------------------------
// bus builder
// ---------------------------------------------------------------------------

function buildBuses(kind: 'default' | 'big', studentId: (k: string) => string, sid: (k: string) => string, design: DesignPerson[]): { buses: PeopleBus[]; assignments: TransportAssignmentResponseDto[] } {
  const specs: BusSpec[] = kind === 'big'
    ? [...DEFAULT_BUSES, ...BIG_BUS_ROWS.map(([place, label, riders, stops], i): BusSpec => ({ key: `bus${i + 4}`, label, routeName: place, plate: `Ba 2 Kha ${5000 + (i + 4) * 37}`, seats: 40, riders, stops: plainStops(place, stops), position: 1 + (i % 4) }))]
    : DEFAULT_BUSES
  const assignments: TransportAssignmentResponseDto[] = []
  const buses = specs.map((b, bi): PeopleBus => {
    const vehicleId = uuid(NS.vehicle, bi + 1)
    const routeId = uuid(NS.route, bi + 1)
    const stopSpecs = b.stops ?? plainStops(b.routeName, 5)
    const stops = stopSpecs.map((s) => ({ stopId: STOP_ID(s.name), name: s.name, pickupTime: s.am, dropTime: s.pm }))
    const driver = b.driverKey && design.some((p) => p.key === b.driverKey) ? sid(b.driverKey) : undefined
    const vehicle: TransportVehicleResponseDto = {
      schoolId: PEOPLE_IDS.schoolId, vehicleId, registrationNumber: b.plate ?? `Ba 2 Kha ${5000 + bi}`, label: b.label, seats: b.seats, ...(driver && { driverStaffId: driver }),
      isActive: true, createdAt: SEED_AT, createdBy: uuid(NS.user, 1), updatedAt: SEED_AT, updatedBy: uuid(NS.user, 1), version: 1,
    }
    const riders: TransportRiderDto[] = []
    const pickups = stopSpecs.slice(0, -1)
    for (let r = 0; r < b.riders; r += 1) {
      // Bus 2's riders are the design's named children, stop by stop; the rest ride in order.
      const named = b.key === 'bus2' ? stopSpecs.flatMap((s) => (s.kids ?? []).map((k) => ({ stop: s, kid: k })))[r] : undefined
      const stop = named?.stop ?? pickups[r % pickups.length]
      const sKey = named ? `kid:${named.kid}` : `${b.key}:rider:${r + 1}`
      const sidv = studentId(sKey)
      const rider: TransportRiderDto = { studentId: sidv, routeId, pickupStopId: STOP_ID(stop.name), dropStopId: STOP_ID(stop.name), startsOn: bsToGregorian(2083, 1, 15) }
      riders.push(rider)
      assignments.push({ schoolId: PEOPLE_IDS.schoolId, ...rider, createdAt: SEED_AT, createdBy: uuid(NS.user, 1), updatedAt: SEED_AT, updatedBy: uuid(NS.user, 1), version: 1 })
    }
    const route: TransportRouteResponseDto = {
      schoolId: PEOPLE_IDS.schoolId, routeId, name: `${b.label} · ${b.routeName}`, stops, vehicleId, ...(driver && { driverStaffId: driver }), riderCount: riders.length,
      isActive: true, createdAt: SEED_AT, createdBy: uuid(NS.user, 1), updatedAt: SEED_AT, updatedBy: uuid(NS.user, 1), version: 1,
    }
    const trip = (direction: 'to_school' | 'from_school', pos: number, time: string, stale = false): TripViewDto => ({
      routeId, tripId: uuid(NS.trip, bi * 2 + (direction === 'to_school' ? 1 : 2)), direction, startedAt: nepal(PEOPLE_TODAY, time), vehicleId,
      position: { latitude: 27.8 + bi * 0.01 + pos * 0.004, longitude: 84.9 + pos * 0.006, recordedAt: stale ? nepal(PEOPLE_TODAY, '07:03') : PEOPLE_NOW }, stale,
    })
    return {
      vehicle, route, riders, stopLandmarks: b.key === 'bus2' ? { 'gajuri-bus-park': 'By the ticket counter', mahadevbesi: 'The bridge, school side', 'gajuri-bazaar': 'Shiva temple, under the mobile tower', thopal: 'Health post gate', dhunibesi: 'Petrol pump, river side', school: 'East gate' } : {},
      ...(b.position !== undefined && { morningTrip: trip('to_school', b.position, hhmm(6 * 60 + 45 + (b.key === 'bus2' ? 12 : 0))), afternoonTrip: trip('from_school', Math.max(0, (b.position ?? 0) - 1), '15:50') }),
    }
  })
  return { buses, assignments }
}

/** The bus view a parent sees for one child (GET /academics/transport/students/:id/bus). */
/** `ride` is null until the child is scanned on; pass the scan times for the on-board and dropped states. */
export function studentBusView(
  school: PeopleSchool,
  studentId: string,
  direction: 'to_school' | 'from_school' = 'to_school',
  ride: StudentBusViewDto['ride'] = null,
): StudentBusViewDto | null {
  const a = school.assignments.find((x) => x.studentId === studentId)
  const bus = a && school.buses.find((b) => b.route.routeId === a.routeId)
  if (!a || !bus) return null
  return {
    studentId, routeId: bus.route.routeId, routeName: bus.route.name, pickupStopId: a.pickupStopId, dropStopId: a.dropStopId, stops: bus.route.stops,
    trip: (direction === 'to_school' ? bus.morningTrip : bus.afternoonTrip) ?? null,
    ride,
  }
}

// ---------------------------------------------------------------------------
// the variants
// ---------------------------------------------------------------------------

/** Janata Secondary School: 48 staff, a girls' and a boys' hostel, three buses. */
export const peopleSchool: PeopleSchool = buildPeopleSchool()

/** The design's "big": 160 staff, six hostels, 14 buses. */
export const bigPeopleSchool: PeopleSchool = buildPeopleSchool({ staff: 160, hostels: 'big', buses: 'big' })

/** A school with nothing added yet: no staff, hostel or buses. */
export const emptyPeopleSchool: PeopleSchool = buildPeopleSchool({ staff: 0, hostels: 'none', buses: 'none' })
