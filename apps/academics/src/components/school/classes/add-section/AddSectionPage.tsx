/**
 * Add a section (design `academics-classes-add-section`): a grade, a letter, a
 * homeroom teacher, seats and a room. The subjects and their teachers are
 * copied from a class the grade already has, in one save. A school with no
 * class to copy gets today's form.
 */
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useDockPlace } from '@edforge/config/dock-place'
import { getSchoolContext, navigateApp } from '@edforge/config/school-context-channel'
import { readApiError } from '@edforge/api-client/errors'
import { CalendarDays, CircleCheck, Plus, Users } from 'lucide-react'
import {
  Button,
  ErrorState,
  Field,
  InlineAlert,
  Input,
  LoadingState,
  NativeSelect,
  NoAccess,
  PageHead,
  TaskCommit,
  TaskPage,
  useIsPhone,
  useMediaQuery,
  useOnlineStatus,
  useTaskFrame,
} from '@edforge/ui'
import { gradeRank } from '../../../../lib/people-insights'
import { useAcademicsI18n } from '../../../../lib/i18n'
import { ENDED_EMPLOYMENT, flattenStaffData, getStaffDisplayName, useSchoolStaff } from '../../../../hooks/useStaff'
import { useSchoolLocations } from '../../../../hooks/useScheduleResources'
import { ClassroomFormPage } from '../../../classrooms/classroom-page/ClassroomFormPage'
import { classNames, gradeWord } from '../classes-model'
import { useClasses, type Classes } from '../useClasses'
import { fullestGrade, gradeChoices, letterIssue, nextLetter, SEATS_MAX, seatsValue, type GradeChoice } from './model'
import { useAddSection, type AddedClass } from './useAddSection'

const TASK_KIND = 'Section'

export function AddSectionPage() {
  const c = useClasses()
  const choices = useMemo(() => gradeChoices(c.data.sections, c.data.rows), [c.data.sections, c.data.rows])
  const staff = useSchoolStaff(c.data.schoolId, c.adds)
  const rooms = useSchoolLocations(c.data.schoolId, c.adds)

  if (!c.adds) return <Shell c={c}><Denied /></Shell>
  if (c.data.loading || staff.isLoading) return <Shell c={c}><Loading /></Shell>
  if (c.data.error || staff.isError) {
    const retry = () => {
      c.data.retry()
      if (staff.isError) void staff.refetch()
    }
    return <Shell c={c}><Failed onRetry={retry} /></Shell>
  }
  if (!choices.length) return <ClassroomFormPage mode="create" />
  return <Form c={c} choices={choices} staff={flattenStaffData(staff.data)} rooms={(rooms.data?.items ?? []).filter((r) => r.isActive !== false)} />
}

/** Whether the shell, not the page, names the task and carries its way out. */
function useInHand() {
  const phone = useIsPhone()
  const touch = useMediaQuery('(hover: none) and (pointer: coarse)')
  return { phone, inHand: phone || touch }
}

function Shell({ c, children, footer }: { c: Classes; children: React.ReactNode; footer?: React.ReactNode }) {
  const { t } = useAcademicsI18n()
  const navigate = useNavigate()
  const { inHand } = useInHand()
  const title = t('classes.add.title')
  const toClasses = () => void navigate({ to: '/classrooms' })
  useDockPlace({ shape: 'task', kind: TASK_KIND })
  useTaskFrame({ title, onCancel: toClasses })
  // The frame draws the trail; it names this address's last step as the page does, and only while the page is open.
  useEffect(() => {
    const name = (label: string) => window.dispatchEvent(new CustomEvent('edforge:crumb', { detail: { segment: 'create', label } }))
    name(title)
    return () => void name('')
  }, [title])
  const count = c.data.sections.length
  const sub = c.data.yearLabel && !c.data.loading ? t('classes.add.sub', { year: c.data.yearLabel, count }) : undefined
  return (
    <TaskPage>
      <div className={inHand ? 'mx-auto max-w-160' : 'max-w-160'}>
        {inHand ? (
          sub && <p className="mt-0 mb-4 text-phone-footnote leading-4.5 text-text-secondary">{sub}</p>
        ) : (
          <PageHead title={title} sub={sub} />
        )}
        {children}
      </div>
      {footer}
    </TaskPage>
  )
}

function Denied() {
  const { t } = useAcademicsI18n()
  return <NoAccess title={t('classes.add.deny.what')} who={t('classes.add.deny.who')} />
}

function Loading() {
  const { t } = useAcademicsI18n()
  return <LoadingState label={t('classes.add.loading')} size="page" />
}

function Failed({ onRetry }: { onRetry: () => void }) {
  const { t } = useAcademicsI18n()
  return <ErrorState title={t('classes.add.loadError')} description={t('common:states.error.body')} onRetry={onRetry} />
}

type Staff = ReturnType<typeof flattenStaffData>
type Rooms = NonNullable<ReturnType<typeof useSchoolLocations>['data']>['items']

interface Saved {
  result: AddedClass
  grade: string
  code: string
  teacher: string
  at: number
}

function Form({ c, choices, staff, rooms }: { c: Classes; choices: GradeChoice[]; staff: Staff; rooms: Rooms }) {
  const { t, i18n } = useAcademicsI18n()
  const navigate = useNavigate()
  const online = useOnlineStatus()
  const { phone, inHand } = useInHand()
  const save = useAddSection()
  const [picked, setPicked] = useState<{ grade?: string; letter?: string; seats?: string }>({})
  // Null until the person chooses: until then the drawing's suggestion stands.
  const [chosenTeacher, setTeacherId] = useState<string | null>(null)
  const [roomId, setRoomId] = useState('')
  const [saved, setSaved] = useState<Saved>()

  const grade = choices.find((g) => g.grade === picked.grade) ?? choices.find((g) => g.grade === fullestGrade(choices))!
  const source = grade.classes[grade.classes.length - 1]!
  const code = (letter: string) => classNames(grade.grade, letter, false, false, t, c.digits, i18n.language).code
  const word = gradeWord(grade.grade, t, c.digits)
  const list = (items: string[]) => new Intl.ListFormat(i18n.language, { type: 'conjunction' }).format(items)
  const classList = list(grade.taken.map(code))

  const letter = (picked.letter ?? nextLetter(grade.taken)).toUpperCase()
  const sharedSeats = grade.classes.every((x) => x.capacity === source.capacity)
  const seats = picked.seats ?? (source.capacity ? String(source.capacity) : '')
  const issue = letterIssue(letter, grade.taken)
  const seatCount = seatsValue(seats)
  const free = nextLetter(grade.taken)

  const fill = (x: (typeof grade.classes)[number]) => (x.capacity ? x.students / x.capacity : 0)
  const fullest = grade.classes.reduce((a, b) => (fill(b) > fill(a) ? b : a))
  const gradeHint = [
    t('classes.add.grade.hint', { count: grade.classes.reduce((n, x) => n + x.students, 0), classes: classList }),
    fullest.capacity ? t('classes.add.grade.full', { class: code(fullest.letter), count: fullest.capacity, students: c.num(fullest.students) }) : '',
  ].filter(Boolean).join(' ')

  const teachers = staff
    .filter((s) => !s.employmentStatus || !ENDED_EMPLOYMENT.has(s.employmentStatus))
    .map((s) => ({ value: s.staffId, label: getStaffDisplayName(s) }))
    .sort((a, b) => a.label.localeCompare(b.label))
  // Someone who already teaches and has no homeroom, nearest to this grade first, counted in the school's grade order.
  const order = [...new Set([grade.grade, ...c.data.rows.map((r) => r.grade)].filter(Boolean))].sort((a, b) => gradeRank(a) - gradeRank(b))
  const distance = (staffId: string) =>
    Math.min(...c.data.rows.filter((r) => r.teacherId === staffId).map((r) => (r.grade ? Math.abs(order.indexOf(r.grade) - order.indexOf(grade.grade)) : order.length)))
  const suggested = teachers
    .filter((o) => !c.rows.some((r) => r.teacherId === o.value) && c.data.rows.some((r) => r.teacherId === o.value))
    .sort((a, b) => distance(a.value) - distance(b.value))[0]
  const teacherId = chosenTeacher ?? suggested?.value ?? ''
  const teacher = teachers.find((o) => o.value === teacherId)
  const teacherHint = () => {
    if (!teacher) return t('classes.add.teacher.later')
    const home = c.rows.find((r) => r.teacherId === teacher.value)
    if (home) return t('classes.add.teacher.has', { class: home.code })
    const taught = c.data.rows.filter((r) => r.teacherId === teacher.value)
    if (!taught.length) return t('classes.add.teacher.none')
    const grades = [...new Set(taught.map((r) => r.grade))]
    const subjects = list([...new Set(taught.map((r) => r.subject).filter(Boolean))])
    const teaches = grades.length === 1 && grades[0] ? `${gradeWord(grades[0], t, c.digits)} ${subjects}` : subjects
    return t('classes.add.teacher.teaches', { what: teaches })
  }

  const used = new Set(c.data.rows.map((r) => r.room).filter(Boolean))
  const roomHint = !rooms.length
    ? t('classes.add.room.none')
    : rooms.every((r) => used.has(r.roomNumber))
      ? t('classes.add.room.allTaken')
      : undefined

  const serverCode = save.isError ? readApiError(save.error).code : undefined
  const taken = issue === 'taken' || serverCode === 'CLASS_EXISTS'
  const letterError =
    issue === 'taken' || serverCode === 'CLASS_EXISTS'
      ? [t('classes.add.letter.taken', { grade: word, class: code(letter) }), free && free !== letter ? t('classes.add.letter.free', { letter: free }) : ''].filter(Boolean).join(' ')
      : issue === 'invalid'
        ? t('classes.add.letter.invalid')
        : undefined
  const seatsError = seats && seatCount === null ? t('classes.add.seats.invalid', { max: c.num(SEATS_MAX) }) : undefined
  const ready = !issue && seatCount !== null && !taken

  const newCode = issue === 'missing' || issue === 'invalid' ? '' : code(letter)
  const change = (next: typeof picked) => {
    setPicked((p) => ({ ...p, ...next }))
    save.reset()
  }

  const submit = () => {
    if (!ready || save.isPending) return
    save.mutate(
      {
        schoolId: c.data.schoolId,
        academicYearId: c.data.yearId,
        gradeLevel: grade.grade,
        sectionLetter: letter,
        copyFromSectionLetter: source.copyLetter,
        maxEnrollment: seatCount!,
        ...(teacher && { classTeacherId: teacher.value }),
        ...(roomId && { locationId: roomId }),
      },
      {
        onSuccess: (result) => setSaved({ result, grade: grade.grade, code: code(result.sectionLetter), teacher: teacher?.label ?? '', at: Date.now() }),
        // The switch went off while the page was open: today's form still adds the section.
        onError: (error) => {
          if (readApiError(error).code === 'ADD_CLASS_DISABLED') void navigate({ to: '/classrooms/create' })
        },
      },
    )
  }
  const cancel = () => void navigate({ to: '/classrooms' })

  if (saved) return <Done c={c} saved={saved} inHand={inHand} />

  const failure = !save.isError || serverCode === 'CLASS_EXISTS'
    ? undefined
    : failureText(t, save.error, { added: newCode, from: code(source.letter) })
  const summary = [t('classes.add.newClass', { grade: word, letter }), teacher?.label, seatCount !== null ? t('classes.add.seatCount', { count: seatCount }) : ''].filter(Boolean).join(' · ')
  const commitLabel = ready ? t('classes.add.commit', { class: newCode }) : t('classes.add.title')
  const blocked = taken ? t('classes.add.pickLetter') : undefined

  const footer = inHand ? (
    <TaskCommit
      outcome={phone || !ready ? undefined : summary}
      blocked={blocked}
      failed={failure}
      busy={save.isPending ? t('common:hig.saving') : undefined}
      wayOut={{ label: t('common:cancel'), onPress: cancel }}
      commit={{ label: commitLabel, icon: <Plus className="h-4.5 w-4.5" aria-hidden="true" />, onPress: submit, enabled: ready }}
    />
  ) : null

  return (
    <Shell c={c} footer={footer}>
      <form
        className="flex flex-col gap-6"
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        {!online && <InlineAlert variant="neutral">{t('classes.add.offline')}</InlineAlert>}
        <div className="grid grid-cols-2 gap-4 phone:grid-cols-1">
          <NativeSelect
            label={t('classes.add.grade.label')}
            optionalText={null}
            options={choices.map((g) => ({ value: g.grade, label: gradeWord(g.grade, t, c.digits) }))}
            value={grade.grade}
            onChange={(v) => {
              setPicked(v ? { grade: v } : {})
              save.reset()
            }}
            helperText={gradeHint}
          />
          <Field
            label={t('classes.add.letter.label')}
            optionalText={null}
            helperText={free && letter === free ? t('classes.add.letter.next', { class: code(source.letter) }) : undefined}
            error={letterError}
          >
            <Input value={letter} maxLength={10} autoCapitalize="characters" autoComplete="off" onChange={(e) => change({ letter: e.target.value })} />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-4 phone:grid-cols-1">
          <NativeSelect
            label={t('classes.add.teacher.label')}
            optionalText={null}
            emptyMessage={t('classes.add.later')}
            options={teachers}
            value={teacherId || null}
            placeholder={t('classes.add.later')}
            clearable
            onChange={(v) => {
              setTeacherId(v ?? '')
              save.reset()
            }}
            helperText={teacherHint()}
          />
          <Field
            label={t('classes.add.seats.label')}
            optionalText={null}
            helperText={seats && seats === String(source.capacity) ? t('classes.add.seats.same', { classes: sharedSeats ? classList : code(source.letter) }) : undefined}
            error={seatsError}
          >
            <Input value={seats} inputMode="numeric" autoComplete="off" onChange={(e) => change({ seats: e.target.value })} />
          </Field>
        </div>
        <NativeSelect
          label={t('classes.add.room.label')}
          optionalText={null}
          emptyMessage={t('classes.add.later')}
          options={rooms.map((r) => ({ value: r.locationId, label: r.roomNumber }))}
          value={roomId || null}
          placeholder={t('classes.add.later')}
          clearable
          onChange={(v) => {
            setRoomId(v ?? '')
            save.reset()
          }}
          helperText={roomHint}
        />
        <section aria-labelledby="add-section-subjects">
          <h2 id="add-section-subjects" className="m-0 mb-2 px-1 font-display text-lg leading-6.5 font-semibold text-text-primary">
            {t('classes.add.subjects.title')}
          </h2>
          <div className="rounded-xl bg-[rgb(var(--background-secondary))] px-4 py-3">
            <p className="m-0 text-phone-subhead leading-5 font-semibold text-text-primary">{t('classes.add.subjects.same', { class: code(source.letter) })}</p>
            <p className="mt-0.5 mb-0 text-phone-footnote leading-4.5 text-text-secondary">{source.subjects.length
              ? t('classes.add.subjects.sub', { subjects: list(source.subjects), class: code(source.letter) })
              : t('classes.add.subjects.teachers', { class: code(source.letter) })}</p>
          </div>
        </section>
        <p className="m-0 text-phone-footnote leading-4.5 text-text-secondary">
          {t(newCode && !taken ? 'classes.add.note' : 'classes.add.noteAny', { class: newCode, classes: classList })}
        </p>
        {!inHand && (
          <div className="mt-1 flex items-center gap-3 border-t border-[rgb(var(--separator))] pt-4">
            <span role={failure ? 'alert' : undefined} className={`min-w-0 flex-1 text-phone-footnote ${failure || blocked ? 'text-[rgb(var(--state-danger-fg))]' : 'text-text-secondary'}`}>
              {failure ?? blocked ?? (ready ? summary : null)}
            </span>
            <Button type="submit" disabled={!ready || save.isPending} aria-busy={save.isPending || undefined}>
              {save.isPending ? (
                t('common:hig.saving')
              ) : failure ? (
                t('common:tryAgain')
              ) : (
                <>
                  <Plus className="h-4.5 w-4.5" aria-hidden="true" />
                  {commitLabel}
                </>
              )}
            </Button>
          </div>
        )}
      </form>
    </Shell>
  )
}

/** What the server said, in words; a lost answer doesn't claim nothing was saved. */
function failureText(t: ReturnType<typeof useAcademicsI18n>['t'], error: unknown, names: { added: string; from: string }): string {
  const { code, status } = readApiError(error)
  if (code === 'CLASS_COURSE_INACTIVE') return t('classes.add.error.course', { class: names.from })
  if (code === 'CLASS_TO_COPY_NOT_FOUND') return t('classes.add.error.source', { class: names.from })
  if (code === 'LOCATION_NOT_FOUND') return t('classes.add.error.room')
  if (status !== undefined && status < 500) return t('classes.add.error.refused', { class: names.added })
  return t('classes.add.error.unknown', { class: names.added })
}

function Done({ c, saved, inHand }: { c: Classes; saved: Saved; inHand: boolean }) {
  const { t, i18n } = useAcademicsI18n()
  const navigate = useNavigate()
  const { code, teacher, result } = saved
  const time = new Intl.DateTimeFormat(i18n.language, { hour: 'numeric', minute: '2-digit', timeZone: getSchoolContext().resolvedSettings?.timezone }).format(saved.at)
  const open = () => {
    const sectionId = result.registerSectionId ?? result.sections[0]?.sectionId
    if (sectionId) void navigate({ to: '/classrooms/$sectionId', params: { sectionId } })
  }
  const next = [
    {
      key: 'students',
      icon: Users,
      title: t('classes.add.done.students'),
      sub: t('classes.add.done.studentsSub', { grade: gradeWord(saved.grade, t, c.digits) }),
      job: t('classes.add.done.studentsJob'),
      // The class's own Add students page: the Students list has no way to put anyone in a class.
      go: () => {
        const sectionId = result.registerSectionId ?? result.sections[0]?.sectionId
        if (sectionId) void navigate({ to: '/classrooms/$sectionId', params: { sectionId }, search: { tab: 'people', mode: 'add' } as never })
      },
    },
    {
      key: 'periods',
      icon: CalendarDays,
      title: t('classes.add.done.periods', { class: code }),
      sub: t('classes.add.done.periodsSub', { class: code }),
      job: t('classes.add.done.periodsJob'),
      go: () => navigateApp('/timetable'),
    },
  ]
  return (
    <Shell
      c={c}
      footer={inHand ? <TaskCommit finished quiet={{ label: t('common:hig.done'), onPress: () => void navigate({ to: '/classrooms' }) }} commit={{ label: t('classes.add.done.open', { class: code }), onPress: open }} /> : null}
    >
      <div className="flex flex-col gap-5">
        <InlineAlert variant="neutral" icon={<CircleCheck className="h-4 w-4" aria-hidden="true" />}>
          {teacher ? t('classes.add.done.readyWith', { class: code, teacher }) : t('classes.add.done.ready', { class: code })}
        </InlineAlert>
        <section aria-labelledby="add-section-next">
          <h2 id="add-section-next" className="m-0 mb-2 px-1 font-display text-lg leading-6.5 font-semibold text-text-primary">
            {t('classes.add.done.next')}
          </h2>
          <ul className="m-0 list-none divide-y divide-[rgb(var(--separator))] rounded-xl bg-[rgb(var(--background-secondary))] p-0">
            {next.map((row) => (
              <li key={row.key} className="flex items-center gap-3 px-4 py-3 phone:flex-wrap">
                <row.icon className="h-5 w-5 flex-none text-text-secondary" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="m-0 text-phone-body font-medium text-text-primary">{row.title}</p>
                  <p className="m-0 text-sm text-text-secondary">{row.sub}</p>
                </div>
                <Button variant="plain" onClick={row.go}>
                  {row.job}
                </Button>
              </li>
            ))}
            {teacher && (
              <li className="px-4 py-3">
                <p className="m-0 text-phone-body font-medium text-text-primary">{teacher}</p>
                <p className="m-0 text-sm text-text-secondary">{t('classes.add.done.teacherSub', { class: code, teacher })}</p>
              </li>
            )}
          </ul>
        </section>
        {!inHand && (
          <div className="mt-2 flex items-center gap-3 border-t border-[rgb(var(--separator))] pt-4">
            <span className="min-w-0 flex-1 text-sm text-text-secondary">{t('classes.add.done.savedAt', { time: c.digits(time) })}</span>
            <Button onClick={open}>{t('classes.add.done.open', { class: code })}</Button>
          </div>
        )}
      </div>
    </Shell>
  )
}
