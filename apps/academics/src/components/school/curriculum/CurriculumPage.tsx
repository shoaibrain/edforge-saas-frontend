/**
 * Curriculum (/curriculum, AC-14, sheet S-4): what each grade studies and who
 * teaches it, one component at every size. Each grade heads its courses and
 * names the classes that use them; each course leads with its teacher's face,
 * or an empty warning ring where a course has none yet. A search over names
 * and codes and a grade band narrow it; a tap opens the course. The grade map
 * and the standards are secondary views behind ⋯.
 */
import { useMemo, useState } from 'react'
import { useNavigate, useRouter, useSearch } from '@tanstack/react-router'
import { Listbox, ListboxButton, ListboxOption, ListboxOptions } from '@headlessui/react'
import { useResourcePermissions } from '@edforge/abac'
import { localDigits } from '@edforge/date-utils'
import { Check, ChevronDown, ChevronRight, Plus, Search, X } from 'lucide-react'
import { Avatar, InlineAlert, ListFilterEmpty, MoreMenu, cn, focusRing, focusRingInset, useIsPhone, useOnlineStatus } from '@edforge/ui'
import { AcademicsPage } from '../../common'
import { useActiveSchoolId } from '../../../stores/app.store'
import { useAcademicsI18n } from '../../../lib/i18n'
import { useYearLabel } from '../../../hooks/useYearLabel'
import { GRADE_BANDS, type GradeBand } from '../../../lib/school/curriculum'
import type { CurriculumModuleSearch } from '../../../lib/school/curriculum-search'
import { gradeWord, sectionLetter } from '../classes/classes-model'
import { filterCurriculum, type CourseRow, type GradeGroup } from './courses-model'
import { CurriculumDenied, CurriculumEmpty, CurriculumError, CurriculumLoading, CurriculumOffline } from './CurriculumStates'
import { useCurriculumCourses } from './useCurriculumCourses'

type Translate = (key: string, options?: Record<string, unknown>) => string

export function CurriculumPage() {
  const { t } = useAcademicsI18n()
  const navigate = useNavigate()
  const perms = useResourcePermissions('courses')
  const back = { label: t('curriculum.back'), href: '/academics', onPress: () => void navigate({ to: '/', search: {} as never }) }
  if (!perms.view)
    return (
      <AcademicsPage kind="pushed" title={t('curriculum.title')} back={back}>
        <CurriculumDenied />
      </AcademicsPage>
    )
  return <CurriculumCourses back={back} canAdd={perms.create} />
}

function CurriculumCourses({ back, canAdd }: { back: { label: string; href: string; onPress: () => void }; canAdd: boolean }) {
  const { t, i18n, formatNumber, formatDate } = useAcademicsI18n()
  const language = i18n.language
  const navigate = useNavigate()
  const router = useRouter()
  const phone = useIsPhone()
  const online = useOnlineStatus()
  const search = useSearch({ strict: false }) as CurriculumModuleSearch
  const schoolId = useActiveSchoolId() || ''
  const data = useCurriculumCourses(schoolId)
  const yearName = useYearLabel()(data.year)
  const [query, setQuery] = useState('')

  const digits = useMemo(() => (s: string) => localDigits(s, language), [language])
  const num = (n: number) => localDigits(formatNumber(n), language)
  const band = search.band ?? null
  const setBand = (next: GradeBand | null) => void navigate({ search: ((prev: Record<string, unknown>) => ({ ...prev, band: next ?? undefined })) as never, replace: true })

  const { curriculum, loading } = data
  const shown = useMemo(() => filterCurriculum(curriculum, { query, band }), [curriculum, query, band])
  const none = !loading && !data.failed && curriculum.groups.length === 0 && curriculum.inactive.length === 0
  const add = () => void navigate({ to: '/curriculum/create' })
  const openView = (tab: 'grade-levels' | 'standards') => void navigate({ search: { tab } as never })
  const hrefOf = (courseId: string) => router.buildLocation({ to: '/curriculum/$courseId', params: { courseId }, search: { tab: undefined } } as never).publicHref
  const open = (courseId: string) => void navigate({ to: '/curriculum/$courseId', params: { courseId }, search: { tab: undefined } } as never)

  const asOf = data.readAt ? localDigits(formatDate(new Date(data.readAt), { hour: 'numeric', minute: '2-digit' }), language) : null
  const f = curriculum.facts
  const n = (count: number) => <b className="font-semibold text-text-primary">{num(count)}</b>
  const ready = !loading && !data.failed && !none

  return (
    <AcademicsPage
      kind="pushed"
      title={t('curriculum.title')}
      sub={yearName ? t('curriculum.sub', { year: yearName }) : undefined}
      back={back}
      action={canAdd && ready ? { label: t('curriculum.addCourse'), icon: Plus, onPress: add } : undefined}
      menu={
        <MoreMenu
          label={t('curriculum.more')}
          items={[
            { label: t('curriculum.views.gradeMap'), onSelect: () => openView('grade-levels') },
            { label: t('curriculum.views.standards'), onSelect: () => openView('standards') },
          ]}
        />
      }
      wide
    >
      <div className="flex flex-col gap-4">
        {loading ? (
          <CurriculumLoading phone={phone} />
        ) : data.failed ? (
          <CurriculumError onRetry={data.retry} />
        ) : none ? (
          <CurriculumEmpty phone={phone} title={yearName ? t('curriculum.empty.title', { year: yearName }) : t('curriculum.empty.titleNoYear')} onAdd={canAdd ? add : undefined} />
        ) : (
          <>
            {!online && <CurriculumOffline time={asOf} />}
            <p className="m-0 text-sm leading-5.5 tabular-nums text-text-secondary">
              {n(f.courses)} {t('curriculum.facts.courses', { count: f.courses })} · {n(f.grades)} {t('curriculum.facts.grades', { count: f.grades })}
              {!data.teachersFailed && (
                <>
                  {' · '}
                  {n(f.withoutTeacher)} {t('curriculum.facts.noTeacher')}
                </>
              )}
              {f.curriculumRef && <> · {t('curriculum.facts.follows', { name: t(`curriculum.ref.${f.curriculumRef}`, { defaultValue: f.curriculumRef }) })}</>}
            </p>
            {data.teachersFailed && (
              <InlineAlert variant="warning" title={t('curriculum.teachersFailed')}>
                <button type="button" onClick={data.retryTeachers} className={cn('rounded text-sm font-semibold text-tint-ink hover:underline', focusRing)}>
                  {t('curriculum.retry')}
                </button>
              </InlineAlert>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <SearchField value={query} onChange={setQuery} phone={phone} t={t} />
              {curriculum.bands.length > 1 && <BandPill value={band} bands={curriculum.bands} onChange={setBand} t={t} />}
            </div>
            {shown.groups.length === 0 && shown.inactive.length === 0 ? (
              <ListFilterEmpty
                listName={t('curriculum.listName')}
                onClear={() => {
                  setQuery('')
                  setBand(null)
                }}
              />
            ) : (
              <div className="grid grid-cols-1 items-start gap-x-6 gap-y-6 xl:grid-cols-2">
                {shown.groups.map((g) => (
                  <GradeSection
                    key={g.grade || '_none'}
                    title={g.grade ? gradeWord(g.grade, t, digits) : t('curriculum.noGrade')}
                    usedBy={g.grade ? usedBy(g, t, digits, language) : null}
                    rows={g.rows}
                    teachersKnown={!data.teachersFailed}
                    hrefOf={hrefOf}
                    open={open}
                    num={num}
                    t={t}
                  />
                ))}
                {shown.inactive.length > 0 && (
                  <GradeSection title={t('curriculum.inactive')} usedBy={null} rows={shown.inactive} teachersKnown={false} hrefOf={hrefOf} open={open} num={num} t={t} />
                )}
              </div>
            )}
          </>
        )}
      </div>
    </AcademicsPage>
  )
}

/** "used by 7 A and 7 B", "used by Grade 9"; nothing when no class takes the grade this year. */
function usedBy(g: GradeGroup, t: Translate, digits: (s: string) => string, language: string): string | null {
  if (g.letters.length === 0) return null
  const grade = gradeWord(g.grade, t, digits)
  const names = g.letters.length <= 1 ? [grade] : g.letters.map((l) => t('classes.section', { grade, letter: sectionLetter(l, language) }))
  const list = new Intl.ListFormat(/^ne\b/i.test(language) ? 'ne' : 'en', { type: 'conjunction' }).format(names)
  return t('curriculum.usedBy', { classes: list })
}

function GradeSection({
  title,
  usedBy: line,
  rows,
  teachersKnown,
  hrefOf,
  open,
  num,
  t,
}: {
  title: string
  usedBy: string | null
  rows: readonly CourseRow[]
  teachersKnown: boolean
  hrefOf: (courseId: string) => string
  open: (courseId: string) => void
  num: (n: number) => string
  t: Translate
}) {
  return (
    <section className="flex min-w-0 flex-col gap-2" aria-label={title}>
      <h2 className="m-0 px-1 font-display text-lg font-semibold leading-6.5 text-text-primary">
        {title}
        {line && <span className="font-normal text-text-tertiary"> · {line}</span>}
      </h2>
      <ul className="m-0 list-none overflow-hidden rounded-xl bg-background-secondary p-0">
        {rows.map((r) => (
          <CourseItem key={r.key} row={r} teachersKnown={teachersKnown} href={hrefOf(r.courseId)} onOpen={() => open(r.courseId)} num={num} t={t} />
        ))}
      </ul>
    </section>
  )
}

function CourseItem({ row, teachersKnown, href, onOpen, num, t }: { row: CourseRow; teachersKnown: boolean; href: string; onOpen: () => void; num: (n: number) => string; t: Translate }) {
  const first = row.teachers[0]
  const lacking = teachersKnown && !first
  const teacher = first ? (row.teachers.length > 1 ? t('curriculum.moreTeachers', { name: first.name, count: row.teachers.length - 1, value: num(row.teachers.length - 1) }) : first.name) : null
  const parts = [row.code, row.periods ? t('curriculum.periods', { count: row.periods, value: num(row.periods) }) : null].filter(Boolean)
  return (
    <li className="border-t-[0.5px] border-separator first:border-t-0">
      <a
        href={href}
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return
          e.preventDefault()
          onOpen()
        }}
        className={cn('flex min-h-14 items-center gap-3 px-4 py-2 text-text-primary no-underline hover:bg-background-tertiary/50', focusRingInset)}
      >
        {first ? (
          <Avatar name={first.name} personId={first.id} personKind="staff" size="md" decorative />
        ) : (
          <span aria-hidden="true" className={cn('h-10 w-10 flex-none rounded-full', lacking ? 'shadow-[inset_0_0_0_1.5px_rgb(var(--state-warning-mark))]' : 'bg-background-tertiary')} />
        )}
        <span className="min-w-0 flex-1">
          <span className="block text-phone-subhead font-semibold leading-5">{row.name}</span>
          <span className="block text-phone-footnote leading-4.5 tabular-nums text-text-secondary">
            {parts.join(' · ')}
            {teacher && <>{parts.length > 0 && ' · '}{teacher}</>}
            {lacking && (
              <>
                {parts.length > 0 && ' · '}
                <span className="text-state-warning-fg">{t('curriculum.noTeacher')}</span>
              </>
            )}
          </span>
        </span>
        <ChevronRight className="h-4.5 w-4.5 flex-none text-text-tertiary" aria-hidden="true" />
      </a>
    </li>
  )
}

function SearchField({ value, onChange, phone, t }: { value: string; onChange: (v: string) => void; phone: boolean; t: Translate }) {
  return (
    <label
      className={cn(
        'flex h-10 touch:h-11 min-w-0 items-center gap-2 rounded-xl bg-background-tertiary px-3 text-text-secondary focus-within:ring-2 focus-within:ring-[rgb(var(--border-focus))]',
        phone ? 'flex-[1_1_100%]' : 'w-60 flex-none',
      )}
    >
      <Search className="h-4 w-4 flex-none" aria-hidden="true" />
      {/* eslint-disable-next-line edforge-design-system/prefer-ui-form-controls -- the design's .ef-search field, drawn as the kit table toolbar draws it */}
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={t('curriculum.search')}
        aria-label={t('curriculum.searchLabel')}
        maxLength={100}
        className="min-w-0 flex-1 border-0 bg-transparent text-phone-subhead text-text-primary outline-none placeholder:text-text-tertiary touch:text-base [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button type="button" onClick={() => onChange('')} aria-label={t('curriculum.clearSearch')} className={cn('grid h-6 w-6 place-items-center rounded-full', focusRing)}>
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      )}
    </label>
  )
}

function BandPill({ value, bands, onChange, t }: { value: GradeBand | null; bands: readonly GradeBand[]; onChange: (b: GradeBand | null) => void; t: Translate }) {
  const choices = GRADE_BANDS.filter((b) => bands.includes(b))
  const shown = value ? t(`curriculum.band.${value}`) : t('curriculum.band.all')
  return (
    <Listbox value={value ?? ''} onChange={(v: string) => onChange((v || null) as GradeBand | null)}>
      <div className="relative flex-none">
        <ListboxButton
          aria-label={t('curriculum.band.label', { value: shown })}
          className={cn(
            'inline-flex h-9 touch:h-11 items-center gap-1.5 whitespace-nowrap rounded-full bg-background-secondary px-3.5 text-sm font-medium text-text-primary shadow-[inset_0_0_0_0.5px_rgb(var(--separator))] transition-colors duration-150 hover:bg-background-tertiary',
            focusRing,
          )}
        >
          {shown}
          <ChevronDown className="h-4 w-4 opacity-70" aria-hidden="true" />
        </ListboxButton>
        <ListboxOptions anchor="bottom start" className="z-50 max-h-72 w-max min-w-[var(--button-width)] overflow-auto rounded-2xl bg-background-elevated p-1.5 shadow-popover [--anchor-gap:4px] focus:outline-none">
          {[{ v: '', label: t('curriculum.band.all') }, ...choices.map((b) => ({ v: b as string, label: t(`curriculum.band.${b}`) }))].map((c) => (
            <ListboxOption key={c.v || '_all'} value={c.v} className={cn('flex cursor-pointer items-center gap-2 rounded-[10px] py-2 pe-3 ps-1.5 text-sm text-text-primary data-[focus]:bg-background-tertiary', focusRingInset)}>
              {({ selected }) => (
                <>
                  <Check className={cn('h-4 w-4', selected ? 'text-tint-ink' : 'invisible')} aria-hidden="true" />
                  <span className="flex-1">{c.label}</span>
                </>
              )}
            </ListboxOption>
          ))}
        </ListboxOptions>
      </div>
    </Listbox>
  )
}
