/**
 * Golden page for the Overview kit (rulebook 5.1): the admin's Today at
 * 10:48 AM on Wednesday, Feb 10, 2027 at Alder Ridge School, the invented US
 * sample school, drawn only from the kit. The design gate calibrates the
 * Overview layout on this page. Development builds only.
 */
import { Banknote, FileText, MessageSquare, UserPlus } from 'lucide-react'
import { Avatar, DaySpine, OverviewColumns, OverviewJob, OverviewLead, OverviewNeeds, OverviewPill, OverviewSection, type SpineRowView } from '@edforge/ui'

const ROWS: SpineRowView[] = [
  { key: 'p1', time: '9:30 AM', name: 'Period 1', st: 'past', items: [{
    key: 'nm', tone: 'warning', title: 'Grade 9 B and Grade 7 A didn’t take attendance',
    sub: 'Period 1 ended at 10:15 AM. Their teachers are Richard Brennan and Bella Rivera.',
    action: <OverviewPill href="#classes-not-marked">See the 2 classes</OverviewPill>,
  }] },
  { key: 'p2', time: '10:15 AM', name: 'Period 2', st: 'now', p: 73, now: { time: '10:48 AM', bell: 'Bell in 12 min' }, items: [
    { key: 'nt', tone: 'warning', title: 'Grade 6 A has no teacher for Art', sub: 'Paige Lawson isn’t in yet · Room 107 · 17 children waiting',
      action: <a href="#find-a-cover" className="ef-sbtn filled">Find a cover</a> },
    { key: 'cv', title: 'Walter Lawson is covering Grade 11 B Science', sub: 'Ryan Doyle is at training until Friday · Room 303' },
  ] },
  { key: 'p3', time: '11:00 AM', name: 'Period 3', st: 'next', items: [{ key: 'lib', title: 'Library visit, Grade 3', sub: 'Library · Monica Jenkins · 31 children' }] },
  { key: 'lunch', time: '11:45 AM', name: 'Lunch', st: 'brk', quiet: '30 minutes. Paul Rivera is on lunch duty.', items: [] },
  { key: 'p4', time: '12:15 PM', name: 'Periods 4 to 6', st: 'later', quiet: 'Nothing out of the ordinary: every class has its teacher.', items: [] },
  { key: 'p7', time: '2:30 PM', name: 'Period 7', st: 'later', items: [{ key: 'trip', at: '2:45 PM', title: 'Grade 4 back from the science museum', sub: 'Gate 2 · 32 children · parents told in the app, 3 haven’t seen it' }] },
  { key: 'p8', time: '3:15 PM', name: 'Period 8', st: 'later', items: [{ key: 'meet', at: '3:30 PM', title: 'Staff meeting', sub: 'Staff room · 48 staff · exams and cover' }] },
  { key: 'home', time: '4:00 PM', name: 'Dismissal', st: 'end', items: [
    { key: 'leave', title: 'Decide 3 staff leave requests before staff go home', sub: 'Angelina Turner, Richard Brennan and Claire Greene · oldest 2 days · two fall on exam days',
      action: <OverviewPill href="#leave">Review 3 leave requests</OverviewPill> },
    { key: 'aide', tone: 'warning', title: 'Bus 3 has no bus aide this afternoon', sub: 'Its aide from Pine Valley Coaches is off today · Nathan Lawson rode it this morning' },
  ] },
]

export default function OverviewGolden() {
  return (
    <div>
      <OverviewColumns
        sideLabel="Not tied to a time"
        main={
          <>
            <OverviewLead eyebrow="This morning, so far" sentence="412 of 438 students are in"
              figures={[{ value: '$273,200', label: 'collected this week' }, { value: '44 of 48', label: 'staff in' }, { value: '26', label: 'classes in session' }]} />
            <DaySpine label="The school day, period by period" nowWord=", now" rows={ROWS} />
          </>
        }
        side={
          <>
            <nav aria-label="Your usual jobs" className="flex flex-wrap gap-2">
              <OverviewJob href="#take-a-payment" icon={<Banknote aria-hidden="true" />}>Take a payment</OverviewJob>
              <OverviewJob href="#admit" icon={<UserPlus aria-hidden="true" />}>Admit a student</OverviewJob>
              <OverviewJob href="#message-parents" icon={<MessageSquare aria-hidden="true" />}>Message parents</OverviewJob>
            </nav>
            <OverviewNeeds beside title="Not on the clock" rows={[{
              key: 'late',
              tile: <span className="grid h-9 w-9 place-items-center rounded-[10px] bg-area-finance-soft text-area-finance-ink"><FileText aria-hidden="true" /></span>,
              title: '24 invoices are late', sub: '$143,280 · up to 72 days late', subTone: 'warning',
              action: <OverviewPill href="#late-invoices">See 24 late invoices</OverviewPill>,
            }]} />
            <OverviewSection
              title="The counter this morning"
              summary="14 payments, $38,400, as of 10:48 AM."
              rows={[
                { key: 'bb', round: true, lead: 'BB', title: 'Blake Bennett, 10 A', sub: 'Card · 10:41 AM', value: '$5,100', strong: true, href: '#payment-bb' },
                { key: 'aa', round: true, lead: <Avatar name="Amelia Adams" personKind="student" />, title: 'Amelia Adams, 9 C', sub: 'Apple Pay · 10:22 AM', value: '$7,950', strong: true, href: '#payment-aa' },
              ]}
              foot={{ text: 'Latest 2 of 14', label: 'See all', href: '#payments' }}
            />
          </>
        }
      />
    </div>
  )
}
