/**
 * A child at the residence, for a parent (design: people/residence/
 * child-residence, `/home?residence=`): the child's ask to go home with Agree
 * and Not this time, the trips before it, and the room. The server admits only
 * a guardian without a contact restriction.
 */
import { useState } from 'react'
import { Check, DoorOpen, House, UserRoundCheck, type LucideIcon } from 'lucide-react'
import { readApiError } from '@edforge/api-client/errors'
import type { FamilyResidentialPass } from '@edforge/api-client/hooks'
import { useDockPlace, useFramePage } from '@edforge/config/dock-place'
import { useTranslation } from '@edforge/i18n'
import { Avatar, Button, Drawer, DrawerFooter, EmptyState, ErrorState, NoAccess, OfflineBanner, RecordGroup, RecordRow, Skeleton, StatusWord, useOnlineStatus, type StatusWordTone } from '@edforge/ui'
import { toast } from 'sonner'
import { PortalRoleProvider } from '../../../lib/portal-role'
import { useSettings } from '../../../lib/shell-context'
import { useAppStore } from '../../../stores/app.store'
import { PortalAccessError } from '../../portal-shared/PortalAccessError'
import { useAnswerChildPass, useChildPasses } from '../leave/useChildPasses'
import { useMyChildren, type ChildOfMine } from '../today/useParentToday'
import { momentOf, nightsOf, rangeOf, waitingPass } from './pass-words'

/** What this parent just did, which the server never says later. */
type Answer = { leaveId: string; said: 'agree' | 'decline' }

const TILE = 'grid h-8 w-8 flex-none place-items-center rounded-lg bg-background-tertiary text-text-secondary [&>svg]:h-5 [&>svg]:w-5'

function Fact({ icon: Icon, title, sub }: { icon: LucideIcon; title: string; sub?: string }) {
  return <RecordRow lead={<span aria-hidden="true" className={TILE}><Icon /></span>} title={title} sub={sub} />
}

function AnswerSheet({ schoolId, child, pass, onClose, onAnswered }: { schoolId: string; child: ChildOfMine; pass: FamilyResidentialPass; onClose: () => void; onAnswered: (a: Answer) => void }) {
  const { t, i18n } = useTranslation('portal')
  const zone = useSettings().timezone ?? undefined
  const online = useOnlineStatus()
  const answer = useAnswerChildPass(schoolId, child.studentId)
  const [failed, setFailed] = useState(false)
  const name = child.firstName

  const say = async (said: Answer['said']) => {
    if (!online || answer.isPending) return
    setFailed(false)
    try {
      await answer.mutateAsync({ leaveId: pass.leaveId, decision: said })
      onAnswered({ leaveId: pass.leaveId, said })
      toast.success(t(said === 'agree' ? 'childResidence.agreedToast' : 'childResidence.declinedToast', { name }))
      onClose()
    } catch (error) {
      // Someone answered first or the request closed: the page reads it again and draws that.
      if (readApiError(error).code === 'RESIDENTIAL_LEAVE_NOT_WAITING') {
        toast(t('childResidence.answeredFirst'))
        onClose()
      } else setFailed(true)
    }
  }
  const nights = nightsOf(pass, zone)

  return (
    <Drawer open onClose={onClose} title={<span data-clarity-mask="true">{t('childResidence.asks', { name })}</span>}>
      <div className="flex flex-col gap-4" data-clarity-mask="true">
        <div className="flex items-center gap-3">
          <Avatar decorative name={`${name} ${child.lastName}`} personId={child.studentId} personKind="student" size="lg" />
          <div>
            <b className="text-lg font-semibold">{nights > 0 ? t('childResidence.nights', { count: nights }) : t('childResidence.dayTrip')}</b>
            <div className="text-phone-footnote text-text-secondary">{t('childResidence.askedBy', { name })}</div>
          </div>
        </div>
        <p className="m-0 text-base leading-6">“{pass.reason}”</p>
        <RecordGroup aria-label={t('childResidence.facts')} className="mb-0">
          <Fact icon={DoorOpen} title={t('childResidence.leaves', { when: momentOf(pass.expectedOut, i18n.language, zone) })} sub={pass.destination} />
          <Fact icon={House} title={t('childResidence.back', { when: momentOf(pass.expectedReturn, i18n.language, zone) })} />
          <Fact icon={UserRoundCheck} title={t('childResidence.collects')} sub={t('childResidence.collectsSub')} />
        </RecordGroup>
      </div>
      <DrawerFooter>
        <div className="flex w-full flex-col gap-2">
          {failed ? (
            <p role="alert" className="m-0 text-sm text-status-error">{t('childResidence.failed', { name })}</p>
          ) : (
            <p className="m-0 text-sm text-text-secondary">{online ? t('childResidence.ifAgree', { name }) : t('childResidence.offline')}</p>
          )}
          <div className="flex gap-2">
            <Button variant="gray" size="lg" className="flex-1" disabled={!online || answer.isPending} onClick={() => void say('decline')}>{t('childResidence.notThisTime')}</Button>
            <Button variant="filled" size="lg" className="flex-1" disabled={!online || answer.isPending} onClick={() => void say('agree')}>
              <Check aria-hidden="true" />
              {t('childResidence.agree')}
            </Button>
          </div>
        </div>
      </DrawerFooter>
    </Drawer>
  )
}

/** A closed or running pass: its line and its status word. */
function useRowWords(name: string, answered: Answer | undefined) {
  const { t, i18n } = useTranslation('portal')
  const zone = useSettings().timezone ?? undefined
  return (p: FamilyResidentialPass): { title: string; sub: string; word: string; tone: StatusWordTone } => {
    const title = t('childResidence.trip', { range: rangeOf(p, zone) })
    const mine = answered?.leaveId === p.leaveId ? answered.said : undefined
    const row = (sub: string, key: string, tone: StatusWordTone = 'neutral') => ({ title, sub, word: t(`childResidence.word.${key}`), tone })
    if (p.status === 'requested') return row(t(mine === 'agree' ? 'childResidence.youAgreed' : p.familyAgreement ? 'childResidence.parentAgreed' : 'childResidence.withHead'), 'waiting', 'warning')
    if (p.status === 'approved') return row(t('childResidence.approvedSub', { out: momentOf(p.expectedOut, i18n.language, zone), back: momentOf(p.expectedReturn, i18n.language, zone) }), 'approved', 'success')
    if (p.status === 'out') return row(p.reason, 'out')
    if (p.status === 'returned') return row(p.reason, 'back')
    if (p.familyAgreement === 'declined') return row(t(mine === 'decline' ? 'childResidence.youDeclined' : 'childResidence.parentDeclined', { name }), 'notThisTime')
    if (p.status === 'rejected') return row(t(p.familyAgreement === 'agreed' ? 'childResidence.headSaidNo' : 'childResidence.schoolSaidNo'), 'notApproved')
    return row(p.familyAgreement === 'waiting' ? t('childResidence.withdrawn') : p.reason, 'closed')
  }
}

function Body({ schoolId, child }: { schoolId: string; child: ChildOfMine }) {
  const { t } = useTranslation('portal')
  const read = useChildPasses(schoolId, child.studentId)
  const [shut, setShut] = useState<string>()
  const [answered, setAnswered] = useState<Answer>()
  const words = useRowWords(child.firstName, answered)
  const zone = useSettings().timezone ?? undefined
  const name = child.firstName

  if (read.isPending) return <div aria-busy="true"><p className="sr-only" role="status">{t('childResidence.loading')}</p><Skeleton className="h-36 rounded-2xl" /></div>
  if (read.isError) {
    const { status } = readApiError(read.error)
    // A refusal never says why, or that there is anything to answer.
    return status === 403 ? <NoAccess page={t('myRoom.residence')} /> : <ErrorState size="page" title={t('childResidence.error', { name })} onRetry={() => void read.refetch()} />
  }

  const { passes, room } = read.data
  const waiting = waitingPass(passes)
  const coming = passes.filter((p) => p !== waiting && (p.status === 'requested' || p.status === 'approved' || p.status === 'out'))
  const past = passes.filter((p) => p !== waiting && !coming.includes(p))
  const section = (title: string, children: React.ReactNode, footer?: string) => (
    <section>
      <h2 className="ef-display m-0 mx-1 mb-2 text-lg font-semibold">{title}</h2>
      <RecordGroup aria-label={title} footer={footer} className="mb-0">{children}</RecordGroup>
    </section>
  )
  const rows = (list: FamilyResidentialPass[]) => list.map((p) => {
    const w = words(p)
    return <RecordRow key={p.leaveId} title={w.title} sub={w.sub} value={<StatusWord tone={w.tone} label={w.word} />} />
  })

  return (
    <>
      <div className="grid gap-6 lg:grid-cols-2" data-clarity-mask="true">
        <div className="flex min-w-0 flex-col gap-6">
          {waiting && section(t('childResidence.waitingYou'), <RecordRow title={t('childResidence.asks', { name })} sub={rangeOf(waiting, zone)} onPress={() => setShut(undefined)} />)}
          {coming.length > 0 && section(t('childResidence.coming'), rows(coming), coming.some((p) => p.status === 'approved') ? t('childResidence.collectsFoot') : undefined)}
          {past.length > 0 && section(t('childResidence.earlier'), rows(past))}
          {passes.length === 0 && <EmptyState size="card" title={t('childResidence.noTrips')} description={t('childResidence.noTripsSub', { name })} />}
        </div>
        {room && section(t('childResidence.room'), <RecordRow title={t('childResidence.roomBed', { room: room.roomName, bed: room.bed })} sub={room.roommates.length ? t('childResidence.with', { names: new Intl.ListFormat('en-US', { type: 'conjunction' }).format(room.roommates.map((r) => r.firstName)) }) : undefined} />)}
      </div>
      {waiting && shut !== waiting.leaveId && (
        <AnswerSheet schoolId={schoolId} child={child} pass={waiting} onClose={() => setShut(waiting.leaveId)} onAnswered={setAnswered} />
      )}
    </>
  )
}

function Residence({ childId }: { childId: string }) {
  const { t } = useTranslation('portal')
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const family = useMyChildren(schoolId ?? '')
  useFramePage({ wide: false })
  useDockPlace({ shape: 'list', kind: 'StudentLeave', places: false, back: { label: t('familyToday.title'), href: '/home' } })

  if (!schoolId) return <NoAccess page={t('myRoom.residence')} />
  if (family.isLoading) return <Skeleton className="h-36 rounded-2xl" />
  if (family.error) return <PortalAccessError error={family.error} portal="parent" onRetry={family.refetch} />
  const child = family.children.find((c) => c.studentId === childId)
  if (!child) return <NoAccess page={t('myRoom.residence')} />

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4">
      <h1 className="ef-display m-0 text-3xl leading-9 font-[650]" data-clarity-mask="true">{t('childResidence.title', { name: child.firstName })}</h1>
      <OfflineBanner />
      <Body schoolId={schoolId} child={child} />
    </div>
  )
}

export default function ChildResidence({ childId }: { childId: string }) {
  return (
    <PortalRoleProvider value="Parent">
      <Residence childId={childId} />
    </PortalRoleProvider>
  )
}
