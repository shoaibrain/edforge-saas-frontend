/**
 * Your picture (design: pending/settings/student-photos, student-photo): pushed
 * from Today, for a student whose school lets them add their own photo. Anyone
 * else is sent to Today. The design draws no page for a student who already
 * added one, so no line claims where the photo shown came from unless it is
 * the school's.
 */
import { useRef } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Navigate } from '@tanstack/react-router'
import { Eye, IdCard, ImagePlus, Undo2, Users } from 'lucide-react'
import { toast } from 'sonner'
import { Avatar, Button, MobilePageFrame, useIsPhone } from '@edforge/ui'
import { useFramePage } from '@edforge/config/dock-place'
import { schoolConfigurationKey } from '@edforge/api-client/school-reads'
import { useTranslation } from '@edforge/i18n'
import { showErrorToast } from '@/components/RequestIdRef'
import { useStudentPhotoGate } from '@/hooks/useOwnPhotoUpload'
import { useStudentIdentity } from '@/hooks/useStudentIdentity'
import { currentPicture, isPicture, sendOwnPicture } from '@/lib/your-picture'
import { PHOTO_TYPES } from '@/lib/settings/photo'
import { serverErrorMessage } from '@/lib/settings/server-errors'
import { useAppStore } from '@/stores/app.store'
import { useAuthStore } from '@/stores/auth.store'
import { PageTitle } from './v2/PageTitle'

const FACTS = [
  ['seen', Eye],
  ['families', Users],
  ['idCard', IdCard],
  ['takeOff', Undo2],
] as const

/** The v2 page margins, on iPad and desktop. A phone's margins are MobilePageFrame's own. */
function WideMargins() {
  useFramePage()
  return null
}

export default function YourPicturePage() {
  const { t } = useTranslation('settings')
  const { t: tc } = useTranslation('common')
  const phone = useIsPhone()
  const gate = useStudentPhotoGate()
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const user = useAuthStore((s) => s.user)
  const { studentId, studentProfile } = useStudentIdentity()
  const queryClient = useQueryClient()
  const input = useRef<HTMLInputElement>(null)

  const key = ['own-picture', schoolId, studentId]
  const picture = useQuery({
    queryKey: key,
    queryFn: () => currentPicture(studentId!, schoolId!),
    enabled: gate === 'allowed' && !!studentId && !!schoolId,
    retry: false,
  })
  const send = useMutation({
    mutationFn: (file: File) => sendOwnPicture(file, studentId!, schoolId!),
    onSuccess: (doc) => {
      void queryClient.invalidateQueries({ queryKey: key })
      if (doc.status === 'quarantined') toast.error(t('serverErrors.invalid'))
      else if (doc.status === 'ready') toast.success(t('account.page.photo.saved'))
      else toast(tc('papers.send.checking'))
    },
    onError: (err: unknown) => {
      // The school may have turned it off since the page opened.
      void queryClient.invalidateQueries({ queryKey: schoolConfigurationKey(schoolId) })
      showErrorToast(serverErrorMessage(err, t), err)
    },
  })

  if (gate === 'no') return <Navigate to="/home" replace />

  const title = t('yourPicture.title')
  const add = t('yourPicture.add')
  const choose = () => input.current?.click()
  const ready = gate === 'allowed' && !!studentId && !send.isPending
  const name = studentProfile ? `${studentProfile.firstName} ${studentProfile.lastName}` : (user?.name ?? '')
  const fromSchool = !!picture.data && picture.data.uploadedBy !== user?.id

  return (
    <MobilePageFrame
      chrome="pushed"
      title={title}
      back={{ label: t('yourPicture.back'), href: '/home' }}
      // iPad and desktop carry the button on the page; only the phone's dock holds it.
      primaryAction={phone ? { label: add, icon: ImagePlus, onPress: choose, enabled: ready } : undefined}
      desktopHeader={
        <>
          <WideMargins />
          <PageTitle title={title} />
        </>
      }
      state={gate === 'loading' ? 'loading' : 'ready'}
    >
      <div className="mx-auto mt-4 max-w-115 text-center">
        <Avatar decorative shape="circle" src={picture.data?.downloadUrl} name={name} className="mx-auto h-32 w-32 text-5xl" />
        {fromSchool && <p className="mb-0 mt-3 text-footnote leading-4.5 text-text-secondary">{t('yourPicture.schoolShows')}</p>}
        <p className="ef-display mx-auto mb-0 mt-4.5 max-w-[30ch] text-xl font-semibold leading-6.5 text-text-primary">{t('yourPicture.lead')}</p>
        {!phone && (
          <div className="mt-5 flex justify-center">
            <Button variant="filled" className="touch:h-11 touch:text-base" onClick={choose} isLoading={send.isPending} disabled={!ready}>
              <ImagePlus className="h-4 w-4" aria-hidden="true" />
              {add}
            </Button>
          </div>
        )}
        <ul className="m-0 mt-7 list-none rounded-2xl bg-background-secondary px-4 py-1 text-left">
          {FACTS.map(([fact, Icon]) => (
            <li key={fact} className="flex gap-3 border-t border-separator py-3 text-sm leading-5 first:border-t-0">
              <Icon className="mt-0.5 h-4 w-4 flex-none text-text-secondary" aria-hidden="true" />
              <span>{t(`yourPicture.facts.${fact}`)}</span>
            </li>
          ))}
        </ul>
      </div>
      <input
        ref={input}
        type="file"
        accept={PHOTO_TYPES.join(',')}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        aria-label={add}
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (!file) return
          if (!isPicture(file)) return void toast.error(t('account.page.photo.type'))
          send.mutate(file)
        }}
      />
    </MobilePageFrame>
  )
}
