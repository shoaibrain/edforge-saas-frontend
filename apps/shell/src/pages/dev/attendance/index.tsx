/**
 * Development fixture for the attendance control (FS-16): the review's sample
 * class (Grade 7 B, Scoggins Middle School) as an everyday roll, and the
 * girls' hostel as a safety roll. `?kind=everyday|safety`, `&photos=none`
 * shows the generated pictures instead of the photo stand-ins, `&size=40`
 * makes a 40-student class for the performance check. The class roll is a
 * task: a phone or a tablet in the hand shows the shell's task bar (Cancel
 * and the short title, FS-8) and no large title, and Save (`&saved=1`) shows
 * the saved roll, on a phone as a pushed screen (MobilePageFrame, ‹ Grade
 * 7 B). The hostel roll is the warden's home: its large title stays and the
 * dock hides.
 */
import { useLayoutEffect, useMemo, useState } from 'react'
import { useNavigate, useRouterState } from '@tanstack/react-router'
import { MobilePageFrame, useIsPhone, useShellTaskBarShown, useTaskFrame, type AttendanceMarkChange, type AttendanceRollEntry } from '@edforge/ui'
import { RollCall } from '@edforge/ui/components/attendance/RollCall'
import { publishPhoneChrome } from '@edforge/config/phone-chrome'
import { standInPhoto } from './stand-in-photo'

const F = ['Aarav', 'Aayusha', 'Bibek', 'Binita', 'Dipesh', 'Kritika', 'Manish', 'Nisha', 'Prabin', 'Pragya', 'Rojina', 'Sandesh', 'Sushmita', 'Ujjwal', 'Yubraj', 'Anjali', 'Saugat', 'Rekha', 'Kiran', 'Sabina', 'Andy', 'Pemba', 'Laxmi', 'Sujan']
const LN = ['Thapa', 'Shrestha', 'Gurung', 'Tamang', 'Rai', 'Magar', 'Adhikari', 'Karki', 'Bhattarai', 'Maharjan', 'Shah', 'Ansel', 'Yadav', 'Sherpa', 'Poudel', 'Khadka', 'Joshi', 'Bajracharya']
const LONG = new Set(['Aayusha', 'Binita', 'Kritika', 'Nisha', 'Pragya', 'Rojina', 'Sushmita', 'Anjali', 'Rekha', 'Sabina', 'Laxmi', 'Sarita', 'Bina', 'Mina', 'Junu', 'Isha', 'Deepa', 'Chandra', 'Nirmala', 'Kopila', 'Rupa', 'Hira', 'Tika', 'Uma', 'Bimala', 'Shanti', 'Durga', 'Sujata', 'Gita', 'Asha', 'Aarati', 'Puja', 'Kabita', 'Anita', 'Srijana', 'Asmita', 'Pratikshya', 'Samjhana', 'Manju', 'Yangchen'])

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

function person(n: number, name: string, photos: boolean, extra: Partial<AttendanceRollEntry> = {}): AttendanceRollEntry {
  const first = name.split(' ')[0]
  return {
    personId: uuid(n),
    name,
    firstName: first,
    rollNumber: n,
    uniqueId: `SR 2081-${String(400 + n * 7).padStart(4, '0')}`,
    photoUrl: photos ? standInPhoto(name, 'student', LONG.has(first) ? 'long' : 'short') : null,
    attendanceEventCategoryDescriptor: 'In Attendance',
    ...extra,
  }
}

function gradeSevenB(size: number, photos: boolean): { roll: AttendanceRollEntry[]; onLeave: string } {
  const all = Array.from({ length: size }, (_, i) => {
    let name = `${F[(i * 7 + 7) % F.length]} ${LN[(i * 5 + 3 + 7) % LN.length]}`
    if (i === 3) name = 'Purna Bahadur Gurung Tamang'
    if (i === 8) name = 'Shreya Laxmi Shrestha Bajracharya'
    return person(i + 1, name, photos)
  })
  const onLeave = all[20].name
  const roll = all
    .filter((_, i) => i !== 20)
    .map((e) =>
      e.rollNumber === 5
        ? { ...e, attendanceEventCategoryDescriptor: 'Unexcused Absence' as const }
        : e.rollNumber === 12
          ? { ...e, attendanceEventCategoryDescriptor: 'Tardy' as const, arrivalTime: '2026-12-16T04:27:00.000Z' }
          : e,
    )
  return { roll, onLeave }
}

const HOSTEL: [string, string, number][] = [
  ['Aarati Shrestha', 'G-11', 1], ['Puja Gurung', 'G-11', 2], ['Sushmita Rai', 'G-11', 3], ['Nisha Tamang', 'G-11', 4],
  ['Kabita Magar', 'G-12', 1], ['Rojina Limbu', 'G-12', 2], ['Anita Thapa', 'G-12', 3],
  ['Srijana Karki', 'G-13', 1], ['Bimala Sherpa', 'G-13', 2], ['Asmita Bhandari', 'G-13', 3], ['Pratikshya Poudel', 'G-13', 4],
  ['Samjhana Lama', 'G-14', 1], ['Manju Chaudhary', 'G-14', 2], ['Sabina Rai', 'G-14', 3], ['Sarita Gurung', 'G-14', 4],
  ['Kritika Adhikari', 'G-15', 1], ['Yangchen Sherpa', 'G-15', 2], ['Bina Rai', 'G-15', 3],
  ['Mina Thapa', 'G-16', 1], ['Junu Magar', 'G-16', 2], ['Isha Karki', 'G-16', 3],
  ['Deepa Lama', 'G-21', 1], ['Chandra Tamang', 'G-21', 2], ['Nirmala Shah', 'G-21', 3], ['Kopila Limbu', 'G-21', 4],
  ['Rupa Sherpa', 'G-22', 1], ['Hira Gurung', 'G-22', 2], ['Tika Rai', 'G-22', 3],
  ['Uma Thapa', 'G-23', 1], ['Bimala Rana', 'G-23', 2], ['Shanti Poudel', 'G-23', 3], ['Durga Bista', 'G-23', 4],
  ['Sujata Pun', 'G-24', 1], ['Gita Shahi', 'G-24', 2], ['Laxmi Oli', 'G-24', 3], ['Asha Malla', 'G-24', 4],
]
const OUT: Record<string, string> = { 'Sushmita Rai': 'Out till Sun 4 PM', 'Srijana Karki': 'Out till tomorrow 5 PM', 'Samjhana Lama': 'Out till tomorrow 4 PM' }

function girlsHostel(photos: boolean): { roll: AttendanceRollEntry[]; room: Map<string, string> } {
  const room = new Map<string, string>()
  let onCampus = 0
  const roll = HOSTEL.map(([name, r], i) => {
    const away = OUT[name]
    const counted = !away && onCampus++ < 24
    const e = person(100 + i, name, photos, {
      rollNumber: undefined,
      attendanceEventCategoryDescriptor: away || counted ? 'In Attendance' : null,
      away,
    })
    room.set(e.personId, `Room ${r}`)
    return e
  })
  return { roll, room }
}

function TaskChrome({ title }: { title: string }) {
  useTaskFrame({ title, onCancel: () => window.history.back() })
  return null
}

function PageChrome({ title }: { title: string }) {
  useLayoutEffect(() => {
    const chrome = publishPhoneChrome({ title, hideTabBar: true })
    return () => chrome.release()
  }, [title])
  return null
}

export default function AttendanceDevPage() {
  const params = new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search)
  const safety = params.get('kind') === 'safety'
  const photos = params.get('photos') !== 'none'
  const size = Number(params.get('size')) || 36
  const pending = params.get('pending') === '1'

  const sample = useMemo(() => (safety ? girlsHostel(photos) : gradeSevenB(size, photos)), [safety, photos, size])
  const [roll, setRoll] = useState(sample.roll)
  // Saved lives in the URL: the shell counts the unsaved class roll as a task screen (isTaskScreen).
  const saved = useRouterState({ select: (s) => (s.location.search as Record<string, unknown>).saved !== undefined })
  const navigate = useNavigate()
  const setSaved = (on: boolean) =>
    void navigate({ to: '.', replace: true, search: (prev: Record<string, unknown>) => ({ ...prev, saved: on ? 1 : undefined }) })

  const title = safety ? 'Tonight’s attendance' : 'Grade 7 B attendance'
  const task = !safety && !saved
  const taskBar = useShellTaskBarShown() && task
  const phone = useIsPhone()
  const pushed = !safety && saved && phone

  const mark = (change: AttendanceMarkChange) => {
    if (saved) setSaved(false)
    setRoll((prev) =>
      prev.map((e) =>
        e.personId === change.personId
          ? { ...e, attendanceEventCategoryDescriptor: change.attendanceEventCategoryDescriptor, arrivalTime: change.arrivalTime ?? null }
          : e,
      ),
    )
  }

  const room = 'room' in sample ? sample.room : undefined
  const groupOf = useMemo(() => (room ? (e: AttendanceRollEntry) => room.get(e.personId) : undefined), [room])
  const onLeave = useMemo(() => ('onLeave' in sample ? [{ name: sample.onLeave, until: 'Friday' }] : undefined), [sample])
  const sub = (
    <p className={taskBar ? 'mb-4 mt-2 text-phone-footnote text-[rgb(var(--text-secondary))]' : 'mb-4 mt-1 text-phone-subhead text-[rgb(var(--text-secondary))]'}>
      {safety ? 'Girls’ hostel · Wednesday, 1 Poush 2083 · opened 8:00 PM' : 'Wednesday, 1 Poush 2083 · 36 students'}
    </p>
  )
  const rollCall = (
    <RollCall
      kind={safety ? 'safety' : 'everyday'}
      roll={roll}
      onMark={mark}
      label={safety ? 'Girls’ hostel' : 'Grade 7 B'}
      saveLabel="Save attendance"
      onSave={() => setSaved(true)}
      pending={pending}
      saved={saved}
      savedNote="Saved at 10:41 AM. Guardians of absent students get a message at 11:00 AM. You can change attendance until the day closes."
      onAddReason={() => undefined}
      onCancel={() => window.history.back()}
      viewerId="dev"
      timeZone="Asia/Kathmandu"
      hint={safety ? 'counted · 3 out on a pass' : undefined}
      onLeave={onLeave}
      groupOf={groupOf}
      compact={safety}
      viewSwitch={!safety}
    />
  )
  if (pushed) {
    return (
      <MobilePageFrame chrome="pushed" title={title} hideTabBar back={{ label: 'Grade 7 B', onPress: () => window.history.back() }}>
        <div>
          {sub}
          {rollCall}
        </div>
      </MobilePageFrame>
    )
  }
  return (
    <div className="mx-auto w-full max-w-190 px-4 pt-6 md:px-8 md:[--attendance-bleed:2rem] lg:max-w-none">
      {task ? <TaskChrome title="Attendance · 7 B" /> : <PageChrome title={title} />}
      {!taskBar && <h1 className="ef-display text-phone-title1 font-[650] leading-8.5 text-[rgb(var(--text-primary))]">{title}</h1>}
      {sub}
      {rollCall}
    </div>
  )
}
