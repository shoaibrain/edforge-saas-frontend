// P-1 · Desktop Home = phone Today, widened (D3, Q7, L-2).
import { EXT } from './kit.mjs'
import { today } from './shared.mjs'

const MAP = { 'today-admin': 'admin', 'today-principal': 'principal', 'today-teacher': 'teacher', 'today-accountant': 'accountant' }
const to = (k) => (MAP[k] ? k : EXT)

const intro = `<h2>P-1 · Home = Today, widened</h2>
Desktop and tablet Home become the phone’s Today (D3): the same large title, the same cards per role, the same Needs you rows and the same lower list. No KPI band, no widget grid. The shell stays as it is today: desktop has the top bar (school switcher, “Good morning” with the BS date, avatar) and the 240 px sidebar; tablet has the top bar with a compact switcher and the 68 px icon rail; only the phone has the dock. <b>Home is renamed Today</b> in the sidebar and rail (a deliberate change).<br><br>
<b>The attendance headline is honest (Q7, L-2):</b> while marking is incomplete it says “212 of 598 marked · 14 of 40 classes”, never a percentage; “94% present” appears only once every class has marked (screen 5).<br>
<b>Badges count only what Needs you lists</b> for that role: admin Academics 26, People 6, Finance 46; principal Academics 26, People 1; teacher Classes 1; accountant Accounts 46, Payments 2. When the last class marks, the 26 goes from Needs you and the badge together (screen 5).<br>
<b>Layout:</b> desktop shows four cards side by side, tablet a 2 × 2 grid; “Coming up” is left out on both because its list sits beside Needs you. Phone: the swipeable cards with dots, unchanged from round 1 except the headline.<br>
Each card’s button opens the place that owns the figure; the figure is the same number there (L-1…L-4). The data source for every figure is in the README.`

const why = {
  admin: 'Admin: Attendance, Fees today, Logins, Exams (Coming up as a card on the phone only). Needs you: 26 classes not marked, 6 staff can’t sign in, 46 accounts late, 2 results to publish; the sidebar badges are exactly those (Academics 26, People 6, Finance 46).',
  principal: 'Principal: Attendance, Fees today, Exams, Staff away (Coming up on the phone). The principal has no Finance place, so the fees card is read-only and opens nothing (data source: the Today summary). Needs you: 26 classes not marked, 2 results, 1 leave request; badges Academics 26 and People 1.',
  teacher: 'Teacher: Up next (Class 7 B at 10:30, your class: roll call not taken), Marks to enter, Your day, Your students. The day follows the Upper bell set in P-8: 9:45, 10:30, 12:15, free 1:30 to 2:10, 2:10, 2:50. Three places only (Today, Classes, Students); badge Classes 1.',
  accountant: 'Accountant: Take a payment, Collected today, Late, Due this week. Needs you: 46 accounts late; 2 payments may be paid twice; 5 children owe and have never paid (all three exist as flags on Payments and Student accounts). Badges Accounts 46, Payments 2. “Late NPR 32.6 lakh” is the Finance overview’s figure, to the rupee.',
}

export default {
  dir: 'P-1-home-today',
  title: 'P-1 · Home = Today, widened (wave 5)',
  intro,
  introText: 'P-1 · Desktop and tablet Home = the phone’s Today, widened. Same cards per role, same Needs you, one home per figure. Honest attendance headline: “212 of 598 marked” until every class has marked; “94% present” only after.',
  questions: [
    '**Four cards on wide screens.** Desktop (four across) and tablet (2 × 2) drop the “Coming up” card because its list sits beside Needs you. Keep, or show all five?',
    '**Where the attendance “no %” rule applies.** The headline shows no percentage until every expected class has marked (Q7). Should the Academics overview’s “attendance by grade” follow the same rule per grade (“Not marked” until the grade is complete)? The boards assume yes.',
    '**Organization admin with several schools.** Today shows the active school. Should an admin with more than one school see an organization Today instead (P-6 covers `/schools`)?',
  ],
  screens: [
    { id: 'today-admin', group: 'Today by role', title: '1 · Organization admin', why: why.admin, render: (d) => today(d, 'admin', to) },
    { id: 'today-principal', group: 'Today by role', title: '2 · Principal', why: why.principal, render: (d) => today(d, 'principal', to) },
    { id: 'today-teacher', group: 'Today by role', title: '3 · Teacher', why: why.teacher, render: (d) => today(d, 'teacher', to) },
    { id: 'today-accountant', group: 'Today by role', title: '4 · Accountant', why: why.accountant, render: (d) => today(d, 'accountant', to) },
    { id: 'today-done', group: 'Honest headline', title: '5 · Principal, after every class has marked', why: 'At 2:00 every class has marked, so the headline becomes “94% present · 562 of 598 students · all 40 classes marked” and its button lists the absent. The “26 classes” row leaves Needs you and the Academics badge goes with it. Before that moment no percentage is shown anywhere (L-2: production showed “100% present” with 17 of 269 marked).', render: (d) => today(d, 'principal', to, 'done') },
  ],
}
