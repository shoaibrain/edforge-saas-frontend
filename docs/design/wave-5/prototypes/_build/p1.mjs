// P-1 · Desktop Home = phone Today, widened (D3, Q7, L-2).
import { EXT } from './kit.mjs'
import { today } from './shared.mjs'

const MAP = { 'today-admin': 'admin', 'today-principal': 'principal', 'today-teacher': 'teacher', 'today-accountant': 'accountant' }
const to = (k) => (MAP[k] ? k : EXT)

const intro = `<h2>P-1 · Home = Today, widened</h2>
Desktop and tablet Home become the phone’s Today (D3): the same large title, the same cards per role, the same Needs you rows and the same lower list. No KPI band, no widget grid. The shell stays as it is today: desktop has the top bar (school switcher, “Good morning” with the BS date, avatar) and the 240 px sidebar; tablet has the top bar with a compact switcher and the 68 px icon rail; only the phone has the dock. <b>Home is renamed Today</b> in the sidebar and rail (a deliberate change).<br><br>
<b>The attendance headline is honest (Q7, L-2):</b> while marking is incomplete it says “113 of 272 marked · 4 of 10 classrooms taken”, never a percentage; “94% present” appears only once every enrolled student is marked (screen 5). The same sentence is used on Today, the Academics overview and Classrooms.<br>
<b>Badges count only what Needs you lists</b> for that role: admin Academics 6, People 3, Finance 64; principal Academics 6, People 1; teacher Classrooms 1; accountant Accounts 64, Payments 2. When the last classroom is taken, the 6 goes from Needs you and the badge together (screen 5).<br>
<b>Layout (round 4, the owner’s T band):</b> on tablet and desktop the four cards become one band. A header row names the day, a picture strip shows the persona’s day (the 10 classrooms for admin and principal, the teacher’s periods, the accountant’s payments as blocks sized by amount), then the same four figures sit as columns divided by hairlines, each with its button as the go link. Needs you and Coming up sit below as panels. “Coming up” is not a figure column because its panel is right there. Phone: the swipeable cards with dots, unchanged from round 1 except the headline.<br>
Each card’s button opens the place that owns the figure; the figure is the same number there (L-1…L-4). The data source for every figure is in the README.<br>
<b>Round 4, rebaselined:</b> each screen now has production’s Home beside it (captured as the organization admin, at the same three widths). Production opens on a KPI band (Enrolled 269 · Active classrooms 10 · Today’s attendance 91.4%, taken in 3 of 10 · Owed now 2.7 crore), then an attendance trend chart with an 80% target line, and a fee card. Proposed drops the band and the widget grid (D3), so the 80% line leaves with the chart. Wherever attendance is judged (Students, classroom Progress, At risk), the line is 90% (Q7, L-17).`

const why = {
  admin: 'Admin: Attendance, Fees today, Logins, Exams (Coming up as a card on the phone only). Needs you: 6 classrooms not marked, 3 staff can’t sign in, 64 accounts late, 2 exams to publish; the sidebar badges are exactly those (Academics 6, People 3, Finance 64).',
  principal: 'Principal: Attendance, Fees today, Exams, Staff away (Coming up on the phone). The principal has no Finance place, so the fees card is read-only and opens nothing (data source: the Today summary). Needs you: 6 classrooms not marked, 2 exams, 1 leave request; badges Academics 6 and People 1.',
  teacher: 'Teacher: Up next (Grade 7 A at 10:30, your classroom: roll call not taken), Marks to enter, Your day, Your students. The day follows the Upper bell set in P-8: 9:45, 10:30, 12:15, free 1:30 to 2:10, 2:10, 2:50. Three places only (Today, Classrooms, Students); badge Classrooms 1.',
  accountant: 'Accountant: Take a payment, Collected today, Late, Due this week. Needs you: 64 accounts late; 2 payments may be paid twice; 3 children owe and have never paid (all three exist as flags on Payments and Student accounts). Badges Accounts 64, Payments 2. “Late NPR 31.4 lakh” is the Finance overview’s figure, to the rupee.',
}
const HOME = { ph: 'phone/01-home.jpg', tb: 'tablet/01-home.jpg', dt: 'desktop/01-home.jpg' }
const asAdmin = 'Production shows every role the admin’s Home; the boards were captured as the organization admin. '
const chg = {
  admin: { closes: ['L-2', 'L-17', 'L-23', 'L-1'], changed: 'Production says “91% · 35 of 269 students marked” on the phone and “91.4% · taken in 3 of 10 classrooms” on desktop. Proposed uses one sentence on every width, “113 of 272 marked · 4 of 10 classrooms taken”, with no percentage until every enrolled student is marked (L-2). The trend chart and its 80% target leave Home with the widget grid; at risk is below 90% wherever it is shown (L-17). “Ready to publish” counts exams, and names cards apart: “2 exams · 51 report cards” (L-23). Owed now leaves Home for Finance, where it has one definition (L-1).' },
  principal: { closes: ['L-2', 'L-23'], changed: asAdmin + 'The principal gets the same attendance sentence and exam wording as the admin, today’s takings without opening Finance, and badges that count only their own Needs you rows.' },
  teacher: { closes: [], changed: asAdmin + 'A teacher today lands on the school-wide KPI page. Proposed starts on their own day: the next classroom (Grade 7 A, roll call not taken), marks to enter, and their periods.' },
  accountant: { closes: ['L-1'], changed: asAdmin + 'Production shows “Owed now 2.7 crore · 31.3 lakh overdue” on Home and 2.52 crore on phone Finance. Proposed shows Late NPR 31.4 lakh with the same meaning and figure on Today, Finance and Student accounts, on every width (L-1).' },
  done: { closes: ['L-2'], changed: 'Production shows a percentage from the first mark (91.4% with 3 of 10 classrooms taken). Proposed says “272 of 272 marked” and shows 94% present only when every enrolled student is marked; the Needs you row and the badge go together.' },
}

export default {
  dir: 'P-1-home-today',
  title: 'P-1 · Home = Today, widened (wave 5)',
  intro,
  introText: 'P-1 · Desktop and tablet Home = the phone’s Today, widened. Same cards per role, same Needs you, one home per figure. Honest attendance headline: “113 of 272 marked” until every enrolled student is marked; “94% present” only after. Production’s Home sits beside each board.',
  questions: [
    '**The T band on wide Today.** Tablet and desktop replace the coloured cards with the overview band (header row, picture strip, four figure columns), the grammar the owner picked on P-3. The phone keeps its swipeable cards. Right split?',
    '**Where the attendance “no %” rule applies.** The headline shows no percentage until every enrolled student is marked (Q7). The Academics overview’s attendance list follows the same rule per classroom (“Not marked”, or “29 of 30 present”). The boards assume that is right.',
    '**Organization admin with several schools.** Today shows the active school. Should an admin with more than one school see an organization Today instead (P-6 covers `/schools`)?',
  ],
  screens: [
    { id: 'today-admin', group: 'Today by role', title: '1 · Organization admin', why: why.admin, today: HOME, ...chg.admin, render: (d) => today(d, 'admin', to) },
    { id: 'today-principal', group: 'Today by role', title: '2 · Principal', why: why.principal, today: HOME, ...chg.principal, render: (d) => today(d, 'principal', to) },
    { id: 'today-teacher', group: 'Today by role', title: '3 · Teacher', why: why.teacher, today: HOME, ...chg.teacher, render: (d) => today(d, 'teacher', to) },
    { id: 'today-accountant', group: 'Today by role', title: '4 · Accountant', why: why.accountant, today: HOME, ...chg.accountant, render: (d) => today(d, 'accountant', to) },
    { id: 'today-done', group: 'Honest headline', title: '5 · Principal, after every student is marked', today: HOME, ...chg.done, why: 'At 2:00 every class has marked, so the headline becomes “272 of 272 marked · 94% present · 16 absent” and its button lists the absent. The “6 classrooms not marked” row leaves Needs you and the Academics badge goes with it. Before that moment no percentage is shown anywhere (L-2: production showed “100% present” with 17 of 269 marked).', render: (d) => today(d, 'principal', to, 'done') },
  ],
}
