/**
 * Development only: the Schedule pattern and the Stream kit in the review's states
 * (/dev/stream?state=default|empty|loading|offline|error|no-access|earlier&persona=parent&week=1;
 * earlier shows Tuesday to Sunday alone, for captures of the lower half),
 * for side-by-side captures with design-review academics/classes/classroom-stream.html
 * and shell/calendar/schedule.html. The classroom page itself (rail, views, composer
 * editor) is AC-08's; this page only lays the kit out as the review does.
 */
import { useState } from 'react'
import { BookOpen, Bell, CircleCheck, Inbox, MessageCircle, UserCheck } from 'lucide-react'
import {
  AbsenceList,
  AttendanceRegister,
  ComingUp,
  ExamRoutineDays,
  MarksDotPlot,
  MeetingSlots,
  SchedulePattern,
  SeenMeter,
  StreamAttachment,
  StreamBody,
  StreamCard,
  StreamComment,
  StreamComposer,
  StreamDay,
  StreamError,
  StreamEvent,
  StreamFirstNote,
  StreamFooter,
  StreamFrame,
  StreamLoading,
  StreamMore,
  StreamNoAccess,
  StreamNowLine,
  StreamOfflineNotice,
  StreamSystemEvent,
  WeekCourseGrid,
  WeekSheet,
  cn,
  useBreakpoint,
} from '@edforge/ui'
import {
  ABSENCES,
  AVERAGE,
  CLASS_PERIODS,
  COMING_UP,
  COMING_UP_FIRST,
  COMING_UP_PARENT,
  DAY_LABEL,
  MARKS,
  ME,
  MEETING,
  NOW,
  REGISTER_MON,
  REGISTER_SUN,
  REGISTER_TODAY,
  REGISTER_TUE,
  ROUTINE,
  WEEK_COURSES,
  WEEK_DAYS,
  staffPic,
  studentPic,
} from './fixture'

const noop = () => undefined
const plain = 'inline-flex min-h-8 items-center gap-1 rounded-[10px] px-2 text-sm font-semibold text-[rgb(var(--tint-ink))]'

export default function StreamKitDevPage() {
  const qs = new URLSearchParams(window.location.search)
  const state = qs.get('state') ?? 'default'
  const parent = qs.get('persona') === 'parent'
  const isPhone = useBreakpoint() === 'phone'
  const [week, setWeek] = useState(qs.get('week') === '1')
  const [mine, setMine] = useState<number | null>(null)

  const header = (
    <header className="mb-5">
      <h1 className="ef-display m-0 text-3xl leading-9 font-semibold">Grade 7 B</h1>
      <p className="mt-1 mb-0 text-phone-subhead text-[rgb(var(--text-secondary))]">
        {parent ? "Aarav's class · class teacher Sita Gurung · Room 207" : 'Class teacher Sita Gurung · Room 207 · 36 students'}
      </p>
    </header>
  )

  if (state === 'error') {
    return <div className="p-6 md:p-8">{header}<StreamError title="Grade 7 B couldn't open" onRetry={noop} /></div>
  }
  if (state === 'no-access') {
    return (
      <div className="p-6 md:p-8">
        {header}
        <StreamNoAccess
          what="Class pages are for the class's teachers, students and families"
          who="Your school admin can give you access if your work needs it."
          action={<a href="/" className={plain}>Back to Today</a>}
        />
      </div>
    )
  }
  if (state === 'loading') return <div className="p-6 md:p-8">{header}<StreamLoading aside={!isPhone} /></div>

  const empty = state === 'empty'
  const schedule = (
    <SchedulePattern
      classPeriods={CLASS_PERIODS}
      nowMinutes={NOW}
      dayLabel={DAY_LABEL}
      current={parent ? undefined : { classPeriodName: 'Period 2', courseTitle: 'Science', staffName: 'Sita Gurung', minutesToBell: 12 }}
      next={parent ? undefined : { courseTitle: 'Mathematics', staffName: 'Krishna Yadav' }}
      sentence={parent ? <>Aarav is in <b className="font-semibold text-[rgb(var(--text-primary))]">Science</b> with Sita Gurung, Room 207</> : undefined}
      trailing={parent ? 'Home time 4:00 PM' : undefined}
      exception="Sunita Rai is off sick. Bikash Lama takes Health at 1:45 PM."
      onOpenWeek={() => setWeek(true)}
    />
  )

  const composer = parent || (isPhone && !empty) ? undefined : (
    <StreamComposer
      author={ME}
      prompt="Tell 7 B and their families something…"
      onCompose={noop}
      jobs={[
        { kind: 'homework', label: 'Give homework', icon: BookOpen },
        { kind: 'notice', label: 'Share a notice', icon: Bell },
        { kind: 'families', label: 'Message families', icon: MessageCircle },
      ]}
    />
  )

  const today = empty ? (
    <StreamDay title="Today" date="Wednesday 1 Poush">
      <StreamNowLine timeLabel="10:48" label="Now, 10:48 AM" />
      <StreamEvent timeLabel="9:30 AM" quiet>
        <StreamSystemEvent
          variant="strip"
          icon={UserCheck}
          head={parent ? "Attendance isn't taken yet today" : <>Attendance · <b>not taken yet</b></>}
          detail={parent ? "You'll see here when Aarav is marked." : '36 students, period 1 began at 9:30 AM'}
          timeLabel="9:30 AM"
        />
      </StreamEvent>
      <StreamEvent>
        <section aria-label="The week" className="rounded-[16px] bg-[rgb(var(--background-secondary))] px-4.5 py-4 shadow-raised">
          <h3 className="ef-display m-0 text-lg leading-6 font-semibold">{parent ? "Aarav's week" : "7 B's week"}</h3>
          <p className="mt-0.5 mb-3.5 text-sm text-[rgb(var(--text-secondary))]">44 periods a week. Friday is a half day; Saturday is off.</p>
          <WeekCourseGrid lite courses={WEEK_COURSES} days={WEEK_DAYS} />
        </section>
      </StreamEvent>
    </StreamDay>
  ) : (
    <StreamDay title="Today" date="Wednesday 1 Poush">
      <StreamNowLine timeLabel="10:48" label="Now, 10:48 AM" />
      {state === 'offline' && !parent && (
        <StreamEvent timeLabel="10:46 AM">
          <StreamCard waiting author={{ ...ME, role: 'Science · notice' }}>
            <StreamBody>Bring your science copies tomorrow for the diagram check in class.</StreamBody>
          </StreamCard>
        </StreamEvent>
      )}
      <StreamEvent timeLabel="10:31 AM">
        <StreamCard
          author={{ ...ME, role: 'Science · homework' }}
          timeLabel="10:31 AM"
          footer={
            parent ? (
              <StreamFooter>
                <span>Aarav saw this at 10:35 AM</span>
                <span className="flex-1" />
                <button type="button" className={plain}><MessageCircle className="size-4" aria-hidden="true" />Ask Sita Gurung</button>
              </StreamFooter>
            ) : (
              <>
                <StreamFooter>
                  <SeenMeter value={22} max={36} label="Seen by 22 of 36 families" />
                  <button type="button" className={plain}>Remind the 14</button>
                </StreamFooter>
                <div className="mt-3 flex flex-col gap-2.5">
                  <StreamComment author={{ name: 'Binita Rai', avatarSrc: studentPic(5) }} timeLabel="10:40">Can I use colour pencils?</StreamComment>
                  <StreamComment author={ME} timeLabel="10:42">Yes, any colours you have.</StreamComment>
                </div>
              </>
            )
          }
        >
          <StreamBody>
            Draw the water cycle and name its four stages: evaporation, condensation, precipitation and collection. Use the worksheet if it helps.
          </StreamBody>
          <div className="mt-2.5 text-phone-footnote font-semibold">Due Friday 3 Poush</div>
          <StreamAttachment title="Water cycle worksheet" detail="PDF · 1 page · 84 KB" href="#" />
        </StreamCard>
      </StreamEvent>
      <StreamEvent timeLabel="10:32 AM" quiet={parent}>
        {parent ? (
          <StreamSystemEvent variant="strip" icon={CircleCheck} head="Aarav was here today" detail="Sita Gurung took attendance at 10:32 AM." timeLabel="10:32 AM" />
        ) : (
          <StreamSystemEvent icon={UserCheck} head={<>Attendance · <b>34 of 36</b> here</>} detail="Taken by Sita Gurung" timeLabel="10:32 AM">
            <AttendanceRegister seats={REGISTER_TODAY} label="34 of 36 here; 2 away" />
            <AbsenceList
              absences={ABSENCES(noop)}
              noteIcon={<Inbox className="size-4" aria-hidden="true" />}
              note="Both families were told in the app at 9:40 AM."
            />
          </StreamSystemEvent>
        )}
      </StreamEvent>
      <StreamEvent timeLabel="8:05 AM">
        <StreamCard
          author={{ name: 'Ramesh Koirala', avatarSrc: staffPic(9), role: 'Principal · to Grades 6 to 8' }}
          timeLabel="8:05 AM"
          title="No school on Wednesday 15 Poush, Tamu Lhosar"
          footer={
            parent ? (
              <StreamFooter>
                <button type="button" className="inline-flex min-h-8 items-center gap-1.5 rounded-[10px] bg-[rgb(var(--tint-soft))] px-3 text-sm font-semibold text-[rgb(var(--tint-ink))]">Acknowledge</button>
                <span>The school sees that you&apos;ve read it.</span>
              </StreamFooter>
            ) : (
              <StreamFooter>
                <SeenMeter value={31} max={36} label="31 of 36 families acknowledged" />
                <button type="button" className={plain}>Remind the 5</button>
              </StreamFooter>
            )
          }
        >
          <StreamBody className="mt-1">
            Lhosar falls after the exam. Marking carries on when school opens again, and marks still close on Friday 17 Poush.
          </StreamBody>
        </StreamCard>
      </StreamEvent>
    </StreamDay>
  )

  const earlier = empty ? null : (
    <>
      <StreamDay title="Tuesday" date="30 Mangsir">
        <StreamEvent timeLabel="2:20 PM">
          <StreamCard
            author={{ name: 'Krishna Yadav', avatarSrc: staffPic(3), role: 'Mathematics · Unit test 3 marks' }}
            timeLabel="2:20 PM"
            footer={
              <StreamFooter>
                {parent ? (
                  <span>Other students&apos; marks stay private; each dot is one student.</span>
                ) : (
                  <>
                    <span>Families saw their own child&apos;s mark only.</span>
                    <span className="flex-1" />
                    <a href="#" className={plain}>Open the marks</a>
                  </>
                )}
              </StreamFooter>
            }
          >
            <StreamBody>
              {parent ? (
                <>Aarav scored <b>16 of 20</b>, above the class average of {AVERAGE}.</>
              ) : (
                <>Average <b>{AVERAGE} of 20</b>, down from 14.6 in Unit test 2. <b>4</b> are below the pass mark.</>
              )}
            </StreamBody>
            <MarksDotPlot
              marks={MARKS(parent)}
              maxPoints={20}
              passMark={8}
              average={AVERAGE}
              averageLabel={`average ${AVERAGE}`}
              passLabel="pass 8"
              mineLabel={parent ? 'Aarav, 16' : undefined}
              label={`36 marks out of 20; class average ${AVERAGE}; pass mark 8`}
            />
          </StreamCard>
        </StreamEvent>
        <StreamEvent timeLabel="11:02 AM">
          <StreamCard
            author={{ name: 'Hari Prasad Joshi', avatarSrc: staffPic(10), role: 'Vice principal · exams' }}
            timeLabel="11:02 AM"
            title="Second terminal exam routine"
          >
            <p className="mt-0.5 mb-3 text-sm text-[rgb(var(--text-secondary))]">
              Poush · 10:00 AM to 12:30 PM each day · Room 207 · no papers on 10 and 11 Poush
            </p>
            <ExamRoutineDays days={ROUTINE} label="Exam days" />
            <p className="mt-3 mb-0 text-sm text-[rgb(var(--text-secondary))]">
              {parent ? "Aarav's admit card is ready from Thursday 9 Poush. Fees are clear." : 'Admit cards from Thursday 9 Poush. Two are held for unpaid fees.'}
            </p>
          </StreamCard>
        </StreamEvent>
        <StreamEvent timeLabel="9:36 AM" quiet>
          <StreamSystemEvent
            variant="strip"
            icon={parent ? CircleCheck : UserCheck}
            head={parent ? 'Aarav was here' : <>Attendance · <b>35 of 36</b> here</>}
            detail={parent ? 'Marked by Sita Gurung at 9:36 AM' : 'Bibek Tamang was away'}
            timeLabel="9:36 AM"
            aside={parent ? undefined : <AttendanceRegister size="compact" seats={REGISTER_TUE} label="35 of 36 here" />}
          />
        </StreamEvent>
      </StreamDay>
      <StreamDay title="Monday" date="29 Mangsir">
        <StreamEvent timeLabel="9:41 AM" quiet>
          <StreamSystemEvent
            variant="strip"
            icon={parent ? CircleCheck : UserCheck}
            head={parent ? 'Aarav was here' : <>Attendance · <b>36 of 36</b> here</>}
            detail={parent ? 'Marked by Sita Gurung at 9:41 AM' : 'Everyone'}
            timeLabel="9:41 AM"
            aside={parent ? undefined : <AttendanceRegister size="compact" seats={REGISTER_MON} label="36 of 36 here" />}
          />
        </StreamEvent>
      </StreamDay>
      <StreamDay title="Sunday" date="28 Mangsir">
        <StreamEvent timeLabel="3:10 PM">
          <StreamCard
            author={{ ...ME, role: 'Class teacher · to families' }}
            timeLabel="3:10 PM"
            title="Parent-teacher meeting before the exams"
            footer={
              <StreamFooter>
                {parent ? (
                  <span>{mine != null ? 'Booked. Sita Gurung will see you in Room 207.' : 'Tap a free time to book it.'}</span>
                ) : (
                  <>
                    <span>14 of 36 families booked</span>
                    <button type="button" className={plain}>Remind the 22</button>
                  </>
                )}
              </StreamFooter>
            }
          >
            <StreamBody className="mt-1">I&apos;d like ten minutes with every family in Room 207. Pick a time that suits you.</StreamBody>
            <MeetingSlots
              days={MEETING(mine)}
              axis={['1:00', '2:30', '4:00 PM']}
              onBook={parent ? (id) => setMine(Number(id)) : undefined}
              label="Meeting times"
            />
          </StreamCard>
        </StreamEvent>
        <StreamEvent timeLabel="9:35 AM" quiet>
          <StreamSystemEvent
            variant="strip"
            icon={parent ? CircleCheck : UserCheck}
            head={parent ? 'Aarav was here' : <>Attendance · <b>34 of 36</b> here</>}
            detail={parent ? 'Marked by Sita Gurung at 9:35 AM' : 'Bibek Tamang and Sushmita Magar were away'}
            timeLabel="9:35 AM"
            aside={parent ? undefined : <AttendanceRegister size="compact" seats={REGISTER_SUN} label="34 of 36 here; 2 away" />}
          />
        </StreamEvent>
      </StreamDay>
    </>
  )

  if (state === 'earlier') {
    return (
      <div className={cn('p-6 md:p-8', isPhone && 'px-4')}>
        <h1 className="sr-only">Grade 7 B</h1>
        <div className={cn(!isPhone && 'lg:grid lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start lg:gap-10')}>
          <StreamFrame end={<StreamMore label="Earlier in Mangsir" onSelect={noop} />}>{earlier}</StreamFrame>
        </div>
      </div>
    )
  }

  return (
    <div className={cn('p-6 md:p-8', isPhone && 'px-4')}>
      {header}
      {state === 'offline' && (
        <StreamOfflineNotice>You&apos;re offline. Showing what was saved at 10:12 AM. Changes you make now will send when you&apos;re back.</StreamOfflineNotice>
      )}
      {schedule}
      <div className={cn(!isPhone && 'lg:grid lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start lg:gap-10')}>
        <StreamFrame
          composer={composer}
          comingUp={
            <ComingUp
              title="Coming up in Poush"
              items={empty ? COMING_UP_FIRST : parent ? COMING_UP_PARENT : COMING_UP}
              footnote={empty ? undefined : 'Also: no school on Wednesday 15 Poush, Tamu Lhosar.'}
            />
          }
          end={
            empty ? (
              <StreamFirstNote>
                Homework, notices, marks and each day&apos;s attendance for 7 B show here as they happen, newest first. Families see what is meant for them.
              </StreamFirstNote>
            ) : (
              <StreamMore label="Earlier in Mangsir" onSelect={noop} />
            )
          }
        >
          {today}
          {earlier}
        </StreamFrame>
        <aside className="hidden lg:block" aria-label="About 7 B (the classroom page's, AC-08)" />
      </div>
      <WeekSheet
        open={week}
        onClose={() => setWeek(false)}
        title="Grade 7 B, week by week"
        summary="44 periods a week. Friday is a half day; Saturday is off."
        todayTitle="Today, Wednesday 1 Poush"
        classPeriods={CLASS_PERIODS}
        nowMinutes={NOW}
        courses={WEEK_COURSES}
        days={WEEK_DAYS}
      />
    </div>
  )
}
