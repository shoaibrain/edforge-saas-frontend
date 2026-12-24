/**
 * Golden page for the Record kit (S1): the Alder Ridge School student record
 * as the organization admin sees it on Feb 10, 2027 (design 2.0.1,
 * academics/students/record). `?state=loading|error|empty` shows the
 * record's frames. Sample school only: every name and figure comes from the
 * design's sample-school/school.json.
 */
import { useState } from 'react'
import { Banknote, ChevronLeft, DoorOpen, MessageCircle, Pencil, Phone, Printer, Send, UserRound } from 'lucide-react'
import {
  EmptyState,
  ErrorState,
  RecordColumns,
  RecordGroup,
  RecordLoading,
  RecordMore,
  RecordPageHead,
  RecordRow,
  recordButton,
} from '@edforge/ui'

type Month = { days: number; firstWeekday: number; holidays?: [number, number][]; absent?: number[]; today?: number; mlk?: number }

const TERM: Month[] = [
  { days: 30, firstWeekday: 0, holidays: [[23, 27]] },
  { days: 31, firstWeekday: 2, holidays: [[21, 31]] },
  { days: 31, firstWeekday: 5, holidays: [[1, 1]], mlk: 18, absent: [6, 20, 28] },
  { days: 28, firstWeekday: 1, today: 10 },
]

function schoolDays(): boolean[] {
  const out: boolean[] = []
  for (const m of TERM) {
    for (let d = 1; d <= m.days; d++) {
      const weekday = (m.firstWeekday + d - 1) % 7
      if (weekday === 0 || weekday === 6) continue
      if (m.holidays?.some(([a, b]) => d >= a && d <= b) || m.mlk === d) continue
      if (m.today && d > m.today) continue
      out.push(m.absent?.includes(d) ?? false)
    }
  }
  return out
}

function TermAtAGlance() {
  return (
    <span aria-hidden="true" className="mt-1.5 flex h-3 max-w-65 items-end gap-0.5">
      {schoolDays().map((absent, i) => (
        <i key={i} className={absent ? 'h-3 flex-1 rounded-[1px] bg-state-danger-mark' : 'h-1.5 flex-1 rounded-[1px] bg-separator'} />
      ))}
    </span>
  )
}

function noop() {}

function Record() {
  return (
    <>
      <RecordPageHead
        name="Ethan Carter"
        personKind="student"
        context={
          <>
            <a href="#classroom" className="font-semibold text-tint-ink no-underline">
              Grade 8 B
            </a>{' '}
            · Homeroom teacher Claire Greene
          </>
        }
        line="Family: Sarah Carter, mother"
        contactLabel="Contact Sarah Carter"
        contact={[
          { label: 'Call', icon: <Phone aria-hidden="true" />, href: 'tel:+19705550112' },
          { label: 'Message', icon: <MessageCircle aria-hidden="true" />, onPress: noop },
        ]}
        actions={
          <>
            <button type="button" className={recordButton.gray}>
              <Send aria-hidden="true" />
              Remind
            </button>
            <button type="button" className={recordButton.filled}>
              <Banknote aria-hidden="true" />
              Take $4,500
            </button>
            <RecordMore
              items={[
                { label: 'Edit', icon: <Pencil />, onSelect: noop },
                { label: 'Print report card', icon: <Printer />, onSelect: noop },
                { label: 'Print ID card', icon: <Printer />, onSelect: noop },
                { label: 'Ethan is leaving the school', icon: <DoorOpen />, onSelect: noop, destructive: true },
              ]}
            />
          </>
        }
      />
      <RecordColumns
        start={
          <>
            <RecordGroup heading="Needs attention" tone="now">
              <RecordRow title="January tuition is 11 days late" sub="$4,500 · due Jan 30" subTone="warn" href="#fees" />
              <RecordRow title="The Jan 20 absence has no reason" sub="Wednesday · marked by Claire Greene" subTone="warn" href="#attendance" />
            </RecordGroup>
            <RecordGroup heading="This term">
              <RecordRow title="Attendance" sub="Absent 3 days this term, last on Jan 28" after={<TermAtAGlance />} href="#attendance" />
              <RecordRow title="Grades" sub="GPA 3.45 · fall term" href="#grades" />
              <RecordRow title="Fees" sub="$4,500 owing · paid through December" href="#fees" />
            </RecordGroup>
            <RecordGroup heading="Coming up">
              <RecordRow title="Science worksheet" sub="Light and shadows" value="Thu, Feb 11" href="#classroom" />
              <RecordRow title="Winter term exams start" sub="5 papers over two weeks" value="Fri, Feb 12" href="#exams" />
            </RecordGroup>
          </>
        }
        end={
          <>
            <RecordGroup heading="Family and health">
              <RecordRow title="Family" sub="Sarah Carter, mother · Robert Carter, father" href="#family" />
              <RecordRow title="Health" sub="Asthma, mild · inhaler in the nurse's room" href="#health" />
            </RecordGroup>
            <RecordGroup heading="Record" tone="quiet">
              <RecordRow title="Details" sub="Student ID 2024-0412 · here since Grade 6" href="#details" />
              <RecordRow title="Papers" sub="Birth certificate and 3 more" href="#papers" />
              <RecordRow title="What changed" sub="Absent Jan 28, marked by Claire Greene" href="#history" />
            </RecordGroup>
          </>
        }
      />
    </>
  )
}

export default function RecordGolden() {
  const [state] = useState(() => new URLSearchParams(window.location.search).get('state'))
  return (
    <div className="px-8 pb-12 pt-0 touch:px-6 phone:px-4!">
      {state === 'loading' ? (
        <RecordLoading name="Ethan Carter" label="Opening Ethan's record…" />
      ) : state === 'error' ? (
        <ErrorState
          title="Ethan's record couldn't open"
          description="The school's server didn't answer. Nothing you entered was lost. Check the connection, then try again."
          onRetry={noop}
          className="max-w-160"
        />
      ) : state === 'empty' ? (
        <EmptyState
          icon={<UserRound aria-hidden="true" />}
          title="This student isn't here any more"
          description="The record may have moved to another school or been removed. Search Students to find them."
          action={
            <button type="button" className={recordButton.plain}>
              <ChevronLeft aria-hidden="true" />
              Back to Students
            </button>
          }
        />
      ) : (
        <Record />
      )}
    </div>
  )
}
