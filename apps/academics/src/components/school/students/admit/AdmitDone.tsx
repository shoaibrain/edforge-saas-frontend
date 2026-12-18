import { Link } from '@tanstack/react-router'
import { AlertTriangle, UserPlus, Wallet } from 'lucide-react'
import { AreaTile, Avatar, cn } from '@edforge/ui'
import { useCurrency } from '@edforge/types/use-currency'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'
import { UploadList } from '../../../common/UploadList'
import { FILLED, GRAY, Group, GroupHead, Row } from './AdmitParts'
import { AdmitIdCard, type Device } from './AdmitPreview'
import { usePhotoUrl } from './usePaper'
import type { Admission } from './useAdmission'
import type { AdmitWords } from './words'

export function AdmitDone({ a, w, device, schoolId }: { a: Admission; w: AdmitWords; device: Device; schoolId: string }) {
  const { formatWhole } = useCurrency({ ...SYSTEM_DEFAULTS, ...getSchoolContext().resolvedSettings })
  const photo = usePhotoUrl(a.papersOn ? a.papers.photo : undefined)
  const done = a.admitted!
  const s = done.section
  const single = (a.sections?.length ?? 0) === 1
  const where = s ? w.className(done.gradeLevel, s.letter, single) : w.grade(done.gradeLevel)
  const phone = device === 'phone'
  const fees = a.admissionFees
  const message = [
    w.t('admit.done.id', { id: done.studentNumber }),
    s?.teacherName ? w.t('admit.done.teacher', { teacher: s.teacherName, name: done.firstName }) : !s ? w.t('admit.done.noClass', { name: done.firstName }) : null,
    done.tcOwed ? w.t('admit.done.tc') : null,
  ]
    .filter(Boolean)
    .join(' ')

  const head = (
    <>
      <Avatar name={done.name} personId={done.studentId} personKind="student" photoUrl={photo} size={phone ? '3xl' : 'xl'} decorative />
      <h2 className="m-0 font-display text-2xl font-semibold leading-7.5 text-text-primary">{w.t('admit.done.title', { name: done.name, where })}</h2>
      <p className="m-0 max-w-140 text-phone-subhead leading-5.5 text-text-secondary">{message}</p>
      <div className={cn('flex flex-wrap gap-2', phone && 'flex-col items-center')}>
        <Link to="/students/$studentId" params={{ studentId: done.studentId }} className={FILLED}>
          {w.t('admit.done.open', { name: done.firstName })}
        </Link>
        <button type="button" className={GRAY} onClick={a.reset}>
          <UserPlus className="h-4 w-4" aria-hidden="true" />
          {w.t('admit.done.another')}
        </button>
      </div>
    </>
  )

  const rows = (
    <Group>
      {s && (
        <Row
          lead={<Avatar name={done.name} personId={done.studentId} personKind="student" photoUrl={photo} size="md" decorative />}
          title={w.t('admit.done.attendance', { cls: w.classCode(done.gradeLevel, s.letter, single) })}
          sub={[s.teacherName, s.room, w.t('admit.done.students', { count: s.enrolled + 1, n: w.digits(s.enrolled + 1) })].filter(Boolean).join(' · ')}
        />
      )}
      {done.siblingName && <Row lead={<Avatar name={done.siblingName} personKind="student" size="md" decorative />} title={w.t('admit.preview.linked', { name: done.siblingName, grade: done.siblingGrade ? w.grade(done.siblingGrade) : '' })} sub={w.t('admit.done.linkedSub')} />}
      {fees && fees.lines.length > 0 && (
        <div className="border-b border-separator px-4 py-2.5 last:border-b-0">
          <AreaTile area="finance" icon={Wallet}>
            <span className="block text-phone-subhead font-semibold leading-5 text-text-primary">{w.t('admit.preview.fees', { amount: formatWhole(fees.total) })}</span>
            <span className="block text-phone-footnote leading-4.5 text-text-secondary">{w.t('admit.preview.feesSub')}</span>
          </AreaTile>
        </div>
      )}
      {done.tcOwed && (
        <Row
          lead={
            <span aria-hidden="true" className="grid h-10 w-10 flex-none place-items-center rounded-[10px] bg-background-tertiary text-text-secondary">
              <AlertTriangle className="h-4 w-4" />
            </span>
          }
          title={w.t('admit.done.tcTitle')}
          sub={w.t('admit.done.tcSub')}
        />
      )}
    </Group>
  )

  const uploads = a.uploads.length > 0 && <UploadList items={a.uploads} label={w.t('admit.done.papers')} t={w.t} waitingText={w.t('admit.done.papersWaiting')} onRetry={a.retryUpload} />

  if (phone) {
    return (
      <div className="flex flex-col items-center gap-3 pt-12 text-center">
        {head}
        <div className="w-full text-left">{rows}</div>
        {uploads}
      </div>
    )
  }
  return (
    <div className={cn('grid items-start', device === 'ipad' ? 'grid-cols-1 gap-6' : 'grid-cols-[minmax(0,1fr)_auto] gap-8')}>
      <div className="flex flex-col gap-3">
        {head}
        {rows}
        {uploads}
      </div>
      <div className="flex flex-col gap-2">
        <GroupHead>{w.t('admit.done.card')}</GroupHead>
        <AdmitIdCard a={a} w={w} device={device} studentNumber={done.studentNumber} schoolId={schoolId} />
      </div>
    </div>
  )
}
