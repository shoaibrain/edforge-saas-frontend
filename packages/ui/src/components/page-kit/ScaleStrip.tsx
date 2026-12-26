/**
 * The scale strip (P-3 `academics-scale`, R4-4): the classrooms today as the
 * picture row of a band (`PulseBand strip`), drawn so it works for a 10-room
 * school and a 114-section one.
 *
 * - Up to 12 classrooms: one tile each with its short code (grade number and
 *   section, never the full name), "29 of 30" and a bar when taken, outlined
 *   in gold when not marked.
 * - Above 12: one row per grade, one square per classroom: filled when taken,
 *   outlined in gold when not marked, a red foot when 3 or more are absent;
 *   "3 of 8 taken" ends the row. Grades are sorted least taken first, so the
 *   ones that need a nudge are on top. From 1280 px the grades sit in two
 *   columns under their full names; narrower rows use the short name, and a
 *   phone counts "3/8".
 *
 * Names never sit inside a square: they are the tooltip and the screen-reader
 * label. Pass only the classrooms expected to meet today. Nothing here reads
 * anything; `scaleCounts` gives the band's columns the same squares to count.
 */
import type { CSSProperties, MouseEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { cn, focusRing } from '../../utils'
import { figureAttrs } from './figure-attrs'
import { useKitText } from './kit-labels'

/** Above this many classrooms the tiles give way to grade rows. */
export const SCALE_TILE_LIMIT = 12
/** A classroom with this many absent or more gets the red foot. */
export const SCALE_ABSENT_FLAG = 3

export interface ScaleRoom {
  id: string
  /** The full name, e.g. "Grade 11 Management, Hotel and Travel B": the tooltip and the label. */
  name: string
  /** The tile's short code: "7 A", "11 Mgmt B". */
  code: string
  /** The grade group's full name: "Grade 11 Management, Hotel and Travel". */
  grade: string
  /** The grade's short name for phone and tablet rows: "11 Mgmt". */
  gradeShort?: string
  students: number
  /** Students present; `null` while attendance is not marked, or when the server does not count who attended. */
  present: number | null
  /** The roll is complete though `present` is not known: drawn as taken, with no count or bar. */
  taken?: boolean
  /** Students absent; `students − present` when left out. */
  absent?: number
  href?: string
}

export interface ScaleStripProps {
  rooms: readonly ScaleRoom[]
  /** Called with the room a tile or square opens (its link still carries `href`). */
  onOpen?: (room: ScaleRoom) => void
  /**
   * The attendance target in percent (ATTENDANCE_TARGET): each tile's bar
   * marks it, and a classroom present below it fills gold instead of teal.
   */
  target?: number
  className?: string
}

const taken = (r: ScaleRoom) => r.present !== null || r.taken === true
const absentOf = (r: ScaleRoom) => (r.present === null ? 0 : r.absent ?? Math.max(0, r.students - r.present))
const low = (r: ScaleRoom) => taken(r) && absentOf(r) >= SCALE_ABSENT_FLAG
/** Present as a share of the classroom, in percent; 0 until counted. */
const share = (r: ScaleRoom) => (r.present !== null && r.students > 0 ? (r.present / r.students) * 100 : 0)

/** What the strip draws, counted the same way: classrooms taken, not marked, and with 3 or more absent. */
export function scaleCounts(rooms: readonly ScaleRoom[]) {
  return {
    classrooms: rooms.length,
    taken: rooms.filter(taken).length,
    notMarked: rooms.filter((r) => !taken(r)).length,
    threePlusAbsent: rooms.filter(low).length,
  }
}

interface GradeRow {
  grade: string
  short: string
  rooms: ScaleRoom[]
  taken: number
}

function byGrade(rooms: readonly ScaleRoom[]): GradeRow[] {
  const rows: GradeRow[] = []
  for (const room of rooms) {
    let row = rows.find((g) => g.grade === room.grade)
    if (!row) rows.push((row = { grade: room.grade, short: room.gradeShort ?? room.grade, rooms: [], taken: 0 }))
    row.rooms.push(room)
    if (taken(room)) row.taken += 1
  }
  // Least taken first: the grades that need a nudge on top, finished grades sink. Ties keep their order.
  return rows.sort((a, b) => a.taken / a.rooms.length - b.taken / b.rooms.length)
}

/** Split a translated sentence around a marked value, so the value alone can be bold. */
const MARK = '⁣'
function marked(text: string): [string, string, string] {
  const [before = '', value = '', after = ''] = text.split(MARK)
  return [before, value, after]
}

export function ScaleStrip({ rooms, onOpen, target, className }: ScaleStripProps) {
  const { t } = useTranslation('common')
  const kit = useKitText()
  const open = (room: ScaleRoom) =>
    onOpen
      ? (e: MouseEvent) => {
          e.preventDefault()
          onOpen(room)
        }
      : undefined
  const label = (room: ScaleRoom) =>
    room.present === null && room.taken
      ? t('pageKit.scale.roomTaken', { name: room.name, count: room.students, students: kit.n(room.students), defaultValue: '{{name}}: taken, {{students}} students' })
      : room.present === null
      ? t('pageKit.scale.roomNotMarked', { name: room.name, count: room.students, students: kit.n(room.students), defaultValue: '{{name}}: not marked yet, {{students}} students' })
      : t('pageKit.scale.roomPresent', { name: room.name, present: kit.n(room.present), students: kit.n(room.students), defaultValue: '{{name}}: {{present}} of {{students}} present' })
  const notMarked = t('pageKit.scale.notMarked', { defaultValue: 'Not marked' })

  if (rooms.length <= SCALE_TILE_LIMIT) {
    return (
      <ul {...figureAttrs('classroomsDue', rooms.length)} aria-label={t('pageKit.scale.classroomsToday', { defaultValue: 'Classrooms today' })} className={cn('m-0 grid list-none grid-cols-5 gap-1.5 p-0 md:gap-2 xl:grid-cols-10', className)}>
        {rooms.map((room) => (
          <li key={room.id} className="min-w-0">
            <a
              href={room.href ?? '#'}
              onClick={open(room)}
              title={room.name}
              aria-label={label(room)}
              className={cn(
                'flex min-w-0 flex-col gap-0.5 rounded-xl p-2 text-2xs no-underline md:px-2.5 md:py-2.25 md:text-xs',
                focusRing,
                taken(room)
                  ? 'bg-[rgb(var(--crayon-teal-soft))] text-[rgb(var(--text-secondary))]'
                  : 'bg-[rgb(var(--background-secondary))] text-[rgb(var(--crayon-gold-ink))] shadow-[inset_0_0_0_1.5px_rgb(var(--crayon-gold))]',
              )}
            >
              <b className="truncate text-phone-body leading-5 text-[rgb(var(--text-primary))]">{room.code}</b>{' '}
              {room.present === null ? (
                <span>{room.taken ? t('pageKit.scale.keyTaken', { defaultValue: 'Taken' }) : notMarked}</span>
              ) : (
                <>
                  <span className="tabular-nums">{t('pageKit.scale.present', { present: kit.n(room.present), students: kit.n(room.students), defaultValue: '{{present}} of {{students}}' })}</span>
                  <span aria-hidden="true" className="relative mt-1 block h-1 overflow-hidden rounded-sm bg-[rgb(var(--background-secondary)/0.7)]">
                    <i
                      data-below-target={target !== undefined && share(room) < target ? '' : undefined}
                      className={cn('block h-full', target !== undefined && share(room) < target ? 'bg-[rgb(var(--crayon-gold))]' : 'bg-[rgb(var(--crayon-teal))]')}
                      style={{ width: `${Math.round(share(room))}%` }}
                    />
                    {target !== undefined && <i data-target="" className="absolute inset-y-0 block w-px bg-[rgb(var(--text-primary)/0.5)]" style={{ left: `${target}%` }} />}
                  </span>
                </>
              )}
            </a>
          </li>
        ))}
      </ul>
    )
  }

  const rows = byGrade(rooms)
  const square = 'block h-3.25 w-3.25 rounded md:h-4 md:w-4 md:rounded-[5px]'
  return (
    <div className={cn('grid gap-3', className)}>
      <ul
        {...figureAttrs('classroomsDue', rooms.length)}
        aria-label={t('pageKit.scale.byGrade', { defaultValue: 'Classrooms today, by grade' })}
        className="m-0 grid list-none gap-1 p-0 xl:grid-flow-col xl:grid-cols-2 xl:grid-rows-[repeat(var(--rows),auto)] xl:gap-x-7"
        style={{ '--rows': Math.ceil(rows.length / 2) } as CSSProperties}
      >
        {rows.map((row) => {
          const all = row.taken === row.rooms.length
          const [before, value, after] = marked(t('pageKit.scale.taken', { taken: `${MARK}${kit.n(row.taken)}${MARK}`, count: kit.n(row.rooms.length), defaultValue: '{{taken}} of {{count}} taken' }))
          return (
            <li key={row.grade} className="grid min-h-5.5 grid-cols-[72px_minmax(0,1fr)_34px] items-center gap-2 md:grid-cols-[84px_minmax(0,1fr)_80px] md:gap-3 xl:grid-cols-[minmax(0,150px)_minmax(0,1fr)_92px]">
              <span title={row.grade} className={cn('truncate text-xs', all ? 'font-medium text-[rgb(var(--text-secondary))]' : 'font-semibold text-[rgb(var(--text-primary))]')}>
                <span className="xl:hidden">{row.short}</span>
                <span className="hidden xl:inline">{row.grade}</span>
              </span>
              <span className="flex flex-wrap gap-1">
                {row.rooms.map((room) => (
                  <a
                    key={room.id}
                    href={room.href ?? '#'}
                    onClick={open(room)}
                    title={room.name}
                    aria-label={label(room)}
                    data-state={!taken(room) ? 'not-marked' : low(room) ? 'absent' : 'taken'}
                    className={cn(
                      square,
                      focusRing,
                      !taken(room)
                        ? 'bg-[rgb(var(--background-secondary))] shadow-[inset_0_0_0_1.5px_rgb(var(--crayon-gold))]'
                        : low(room)
                          ? 'bg-[rgb(var(--crayon-teal))] shadow-[inset_0_-5px_0_rgb(var(--crayon-red))]'
                          : 'bg-[rgb(var(--crayon-teal))]',
                    )}
                  />
                ))}
              </span>
              <span className="whitespace-nowrap text-right text-xs tabular-nums text-[rgb(var(--text-secondary))]">
                <span className="md:hidden">
                  <b className="text-[rgb(var(--text-primary))]">{kit.n(row.taken)}</b>/{kit.n(row.rooms.length)}
                </span>
                <span className="hidden md:inline">
                  {before}
                  <b className="text-[rgb(var(--text-primary))]">{value}</b>
                  {after}
                </span>
              </span>
            </li>
          )
        })}
      </ul>
      <p className="m-0 flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-xs text-[rgb(var(--text-secondary))]">
        <span className="inline-flex items-center gap-1.5">
          <i aria-hidden="true" className="block h-3 w-3 rounded bg-[rgb(var(--crayon-teal))]" />
          {t('pageKit.scale.keyTaken', { defaultValue: 'Taken' })}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i aria-hidden="true" className="block h-3 w-3 rounded shadow-[inset_0_0_0_1.5px_rgb(var(--crayon-gold))]" />
          {notMarked}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i aria-hidden="true" className="block h-3 w-3 rounded bg-[rgb(var(--crayon-teal))] shadow-[inset_0_-4px_0_rgb(var(--crayon-red))]" />
          {t('pageKit.scale.keyAbsent', { n: kit.n(SCALE_ABSENT_FLAG), defaultValue: '{{n}} or more absent' })}
        </span>
        <span className="md:ml-auto">{t('pageKit.scale.order', { defaultValue: 'Not-marked grades first' })}</span>
      </p>
    </div>
  )
}
