// P-1 · Desktop Home = phone Today, widened (D3, Q7, L-2).
import { EXT } from './kit.mjs'
import { today } from './shared.mjs'

const MAP = { 'today-admin': 'admin', 'today-principal': 'principal', 'today-teacher': 'teacher', 'today-accountant': 'accountant' }
const to = (k) => (MAP[k] ? k : EXT)

const intro = `<h2>P-1 · Home = Today, widened</h2>
Desktop and tablet Home become the phone’s Today (D3): the same large title, the same cards in the same order per role, the same Needs you rows and the same lower list. No KPI band and no widget grid. On desktop the existing shell keeps its top bar (the school switcher, “Good morning” with the BS date, the avatar) and its sidebar. Every figure on Today has one home, its module overview, and shows the same number there (L-1…L-4).<br><br>
<b>The attendance headline is honest (Q7, L-2):</b> while marking is incomplete it says “212 of 598 marked · 14 of 40 classes”, never a percentage; “94% present” appears only once every class has marked (screen 5).<br><br>
<b>Desktop:</b> the cards sit side by side (four at most; the “Coming up” card is left out because its list sits right beside Needs you), with Needs you and the role’s list in two columns. <b>Tablet:</b> the phone’s swipeable cards with dots, then the two lists in two columns. <b>Phone:</b> unchanged from round 1 except the headline. Persona places in the dock and sidebar follow P-4. The list pages behind each card keep their existing desktop design (P-2).`

const why = {
  admin: 'Admin: Attendance (brand), Fees today, Staff sign-ins, Exams; Coming up as a card on phone and tablet, as the list on desktop. Each card’s button opens the place that owns the figure. The desktop sidebar has the dock’s Level 1 places with the same badges, plus Calendar and Settings as they are today.',
  principal: 'Principal: Attendance, Not marked yet, Exams, Staff away, Coming up. One denominator per figure: “26 classes” on the card, in Needs you and on the button.',
  teacher: 'Teacher: Up next, Marks to enter, Your day, Your students, then Needs you and Your day. Three places only (Today, Classes, Students): a simpler app, not the admin app with things hidden.',
  accountant: 'Accountant: Take a payment (brand), Collected today, Overdue, Due this week; Needs you and Just now. Today replaces the admin home and the Finance overview for this role. “Overdue NPR 32.6 lakh” is the Finance overview’s figure, to the rupee.',
}

export default {
  dir: 'P-1-home-today',
  title: 'P-1 · Home = Today, widened (wave 5)',
  intro,
  introText: 'P-1 · Desktop and tablet Home = the phone’s Today, widened. Same cards per role, same Needs you, one home per figure. Honest attendance headline: “212 of 598 marked” until every class has marked; “94% present” only after.',
  questions: [
    '**Desktop card count.** Desktop shows four cards side by side and drops the “Coming up” card because its list sits beside Needs you. Keep, or show all five in a scrolling row as on the phone?',
    '**Where the attendance “no %” rule applies.** The headline shows no percentage until every expected class has marked (Q7). Should the Academics overview’s “attendance by grade” follow the same rule per grade (“Not taken” until the grade is complete)? The boards assume yes.',
    '**Organization admin with several schools.** Today shows the active school. Should an admin with more than one school see an organization Today instead (P-6 covers `/schools`)?',
  ],
  screens: [
    { id: 'today-admin', group: 'Today by role', title: '1 · Organization admin', why: why.admin, render: (d) => today(d, 'admin', to) },
    { id: 'today-principal', group: 'Today by role', title: '2 · Principal', why: why.principal, render: (d) => today(d, 'principal', to) },
    { id: 'today-teacher', group: 'Today by role', title: '3 · Teacher', why: why.teacher, render: (d) => today(d, 'teacher', to) },
    { id: 'today-accountant', group: 'Today by role', title: '4 · Accountant', why: why.accountant, render: (d) => today(d, 'accountant', to) },
    { id: 'today-done', group: 'Honest headline', title: '5 · Principal, after every class has marked', why: 'At 2:00 every class has marked, so the headline becomes “94% present · 562 of 598 students · all 40 classes marked” and its button lists the absent. Before that moment no percentage is shown anywhere (L-2: production showed “100% present” with 17 of 269 marked).', render: (d) => today(d, 'principal', to, 'done') },
  ],
}
