/**
 * A new school's Today before its first day, for the admin and the principal:
 * the one step that comes next, the classes once there are any, and what is set
 * up so far, each opening its own page (design shell/today/new-school).
 */
import { Board, ErrorState, OfflineBanner, Skeleton, Strip, buttonVariants, cn, focusRing, useOnlineStatus, type DayClass } from '@edforge/ui'
import { PageTitle } from '../PageTitle'
import { longDay } from '../long-day'
import { setupCopy, setupPath } from './model/new-school'
import { clock } from './model/words'
import type { NewSchool } from './useNewSchool'

const WITH_FACES = new Set(['students', 'timetable', 'fees'])

export function NewSchoolPage({ today, now, children }: { today: string; now: string; children: React.ReactNode }) {
  const online = useOnlineStatus()
  return (
    <div className="px-8 pb-8 pt-2 max-md:px-4">
      <PageTitle dated title="Today" line={`${longDay(today).replace(/,? \d{4}(?= ·|$)/, '')} · ${clock(now)}`} />
      {!online && <OfflineBanner />}
      {children}
    </div>
  )
}

export function Loading() {
  return (
    <div aria-busy="true">
      <p className="sr-only" role="status">Loading Today…</p>
      <Skeleton className="mb-3 h-11 w-2/3 rounded-lg" />
      <Skeleton className="mb-6 h-6 w-1/2 rounded-lg" />
      <Skeleton className="h-24 w-full rounded-2xl" />
    </div>
  )
}

export function Headline({ id, title, line }: { id: string; title: string; line: string }) {
  return (
    <>
      <h2
        id={id}
        className={
          /* allow-arbitrary-spacing: the new school's headline, the drawing's .obfig (44px; 36px on a phone) */
          'ef-display m-0 text-[44px] font-[650] leading-12 tracking-[-0.02em] tabular-nums max-md:text-4xl max-md:leading-10.5'
        }
      >
        {title}
      </h2>
      {line && <p className="mb-0 mt-2 max-w-155 text-phone-body leading-6.5 text-text-secondary">{line}</p>}
    </>
  )
}

export function NewSchoolSetup({ school: read, who, today, now }: {
  school: Extract<NewSchool, { state: 'setup' | 'loading' | 'failed' }>
  who: 'admin' | 'principal'
  today: string
  now: string
}) {
  const page = (body: React.ReactNode) => (
    <NewSchoolPage today={today} now={now}>
      {body}
    </NewSchoolPage>
  )
  if (read.state === 'loading') {
    return page(
      <Loading />,
    )
  }
  if (read.state === 'failed') return page(<ErrorState title="Today couldn't load" description="The school's server didn't answer. Nothing you entered was lost. Check the connection, then try again." onRetry={read.retry} />)

  const { view, classes, done } = read
  const copy = setupCopy(view.next, view.later, who, read.school, classes.length, classes.filter((c) => c.teacher).length)
  if (!copy) return null
  const board: DayClass[] = classes.map((c) => ({ name: c.name, grade: c.grade, teacher: { name: c.teacher } }))
  return page(
    <div className="grid items-start gap-16 xl:grid-cols-[minmax(0,1fr)_340px]">
      <section aria-labelledby="next-step" className="min-w-0">
        <Headline id="next-step" title={copy.headline} line={copy.line} />
        {board.length > 0 && view.next !== 'year' && view.next !== 'classes' && (
          <div className="mt-4">
            {WITH_FACES.has(view.next) ? <Board classes={board} label={`${classes.length} classes, by grade`} /> : <Strip classes={board} label={`${classes.length} classes, by grade`} />}
          </div>
        )}
        <div className="mt-7">
          <a href={copy.to} className={cn(buttonVariants({ variant: copy.filled ? 'filled' : 'gray' }), 'no-underline max-md:flex max-md:w-full max-md:justify-center')}>{copy.button}</a>
        </div>
        <p className="mb-0 mt-3.5 text-phone-footnote text-text-secondary">{copy.then}</p>
      </section>
      <aside aria-labelledby="set-up">
        <h2 id="set-up" className="m-0 mb-4 text-phone-body font-semibold">Set up so far</h2>
        {done.map((d) => {
          const open = d.step === 'details' ? null : setupPath(d.step)
          return (
            <div key={d.step} className="border-t-[0.5px] border-separator py-3">
              {open ? <a href={open} className={cn('rounded text-phone-subhead font-semibold text-tint-ink no-underline', focusRing)}>{d.title}</a> : <b className="text-phone-subhead font-semibold">{d.title}</b>}
              <p className="m-0 text-sm leading-5 text-text-secondary">{d.line}</p>
            </div>
          )
        })}
      </aside>
    </div>,
  )
}
