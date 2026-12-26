/**
 * The student-photos place (design: pending/settings/student-photos), at
 * /settings?view=student-photos. A student gets Your picture; the organization
 * admin turns it on or off; the principal reads it; nobody else opens it.
 */
import { lazy, Suspense, useEffect } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Building2, Camera, Contrast, Languages, LogOut, Settings, Sun, UserRound, Users, type LucideIcon } from 'lucide-react'
import { toast } from 'sonner'
import { FreshLine, MobilePageFrame, NoAccess, useOnlineStatus } from '@edforge/ui'
import { Switch } from '@edforge/ui/forms'
import { useDockPlace, useFramePage } from '@edforge/config/dock-place'
import { SCHOOL_READ_STALE_MS, schoolConfigurationKey } from '@edforge/api-client/school-reads'
import { useTranslation } from '@edforge/i18n'
import { showErrorToast } from '@/components/RequestIdRef'
import { rolesAt } from '@/lib/shell-people'
import { serverErrorMessage } from '@/lib/settings/server-errors'
import { tenantService } from '@/services/tenant.service'
import { useAppStore } from '@/stores/app.store'
import { useAuthStore } from '@/stores/auth.store'
import { PageTitle } from './v2/PageTitle'

const YourPicturePage = lazy(() => import('./YourPicturePage'))

export default function StudentPhotosPage() {
  const { t } = useTranslation('settings')
  const user = useAuthStore((s) => s.user)
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const isAdmin = user?.globalRole === 'TenantAdmin'
  const roles = user && schoolId ? rolesAt(user, schoolId) : []

  if (!isAdmin && roles.includes('Student')) {
    return (
      <Suspense fallback={null}>
        <YourPicturePage />
      </Suspense>
    )
  }
  if (!schoolId) return null
  if (!isAdmin && !roles.includes('Principal')) {
    return <NoAccess page={t('studentPhotos.title')} title={t('studentPhotos.noAccessTitle')} who={t('studentPhotos.noAccessWho')} />
  }
  return <SchoolSetting schoolId={schoolId} canChange={isAdmin} />
}

/** The v2 page margins, on iPad and desktop. */
function WideMargins() {
  useFramePage()
  return null
}

function SchoolSetting({ schoolId, canChange }: { schoolId: string; canChange: boolean }) {
  const { t } = useTranslation('settings')
  const online = useOnlineStatus()
  const queryClient = useQueryClient()
  const key = schoolConfigurationKey(schoolId)
  const config = useQuery({
    queryKey: key,
    queryFn: () => tenantService.getSchoolConfiguration(schoolId),
    staleTime: SCHOOL_READ_STALE_MS,
  })
  const save = useMutation({
    mutationFn: (next: boolean) => tenantService.updateSchoolConfiguration(schoolId, { features: { studentSelfPhotoUpload: next } } as never),
    onSuccess: async (_, next) => {
      await queryClient.invalidateQueries({ queryKey: key })
      toast.success(t(next ? 'studentPhotos.turnedOn' : 'studentPhotos.turnedOff'), {
        action: { label: t('studentPhotos.undo'), onClick: () => save.mutate(!next) },
      })
    },
    onError: (err: unknown) => showErrorToast(serverErrorMessage(err, t), err),
  })

  const saved = (config.data as { features?: { studentSelfPhotoUpload?: boolean } } | undefined)?.features?.studentSelfPhotoUpload === true
  const on = save.isPending ? save.variables : saved
  const title = t('studentPhotos.title')
  const settings = t('studentPhotos.back')
  useDockPlace({ shape: 'record', kind: 'SchoolSettings', back: { label: settings, href: '/settings' } })
  // The place is a view of /settings, so the frame has no path to build its trail from.
  useEffect(() => {
    const send = (items: { label: string; path?: string }[]) => window.dispatchEvent(new CustomEvent('edforge:trail', { detail: { path: '/settings', items } }))
    send([{ label: settings, path: '/settings' }, { label: title }])
    return () => void send([])
  }, [settings, title])
  const why = !canChange ? t('studentPhotos.adminOnly') : !online ? t('studentPhotos.needsInternet') : null
  const failed = save.isError ? t(saved ? 'studentPhotos.failedOn' : 'studentPhotos.failedOff') : null

  return (
    <MobilePageFrame
      chrome="root"
      title={title}
      desktopHeader={
        <>
          <WideMargins />
          <PageTitle title={title} />
        </>
      }
      state={config.isLoading ? 'loading' : !config.data ? 'error' : 'ready'}
      onRetry={() => void config.refetch()}
    >
      {/* One block: the phone frame spaces its own children, and the drawing sets these gaps. */}
      <div>
        <p className="ef-display mb-1.5 mt-0 md:mt-2 max-w-[34ch] text-xl font-[650] leading-6.5 text-text-primary md:text-2xl md:leading-7.5">
          {t(on ? 'studentPhotos.leadOn' : 'studentPhotos.leadOff')}
        </p>
        <FreshLine asOf={config.dataUpdatedAt} />

        <div className="mt-4 grid gap-x-6 md:mt-5 lg:grid-cols-[minmax(0,1fr)_21.25rem]">
          <div className="min-w-0">
            <div className="rounded-xl bg-background-secondary px-4 py-3.5">
              <div className="flex items-center gap-4">
                <div className="min-w-0 flex-1">
                  <p id="student-photos-switch" className="m-0 text-base font-semibold leading-5.5 text-text-primary">{t('studentPhotos.switch')}</p>
                  <p className="m-0 mt-0.5 text-footnote leading-4.5 text-text-secondary">{t('studentPhotos.switchHelp')}</p>
                </div>
                <Switch
                  checked={on}
                  disabled={!!why || save.isPending}
                  onChange={(next) => save.mutate(next)}
                  aria-labelledby="student-photos-switch"
                  aria-describedby={why ? 'student-photos-why' : failed ? 'student-photos-failed' : undefined}
                />
              </div>
              {why && <p id="student-photos-why" className="m-0 mt-3 text-sm leading-5 text-text-secondary">{why}</p>}
              {!why && failed && <p id="student-photos-failed" role="alert" className="m-0 mt-3 text-sm leading-5 text-state-danger-fg">{failed}</p>}
            </div>
            {on && <p className="mx-4 mb-0 mt-2.5 text-sm leading-5 text-text-secondary">{t('studentPhotos.offHides')}</p>}
            <div className="mt-6 lg:hidden">
              <Preview on={on} />
            </div>
            <div className="mt-6">
              <WhoAdds on={on} />
            </div>
            <WhichShows />
          </div>
          <div className="hidden lg:block">
            <Preview on={on} />
          </div>
        </div>
      </div>
    </MobilePageFrame>
  )
}

const MENU_ROWS = [
  ['appearance', Sun],
  ['contrast', Contrast],
  ['language', Languages],
  ['settings', Settings],
  ['signOut', LogOut],
] as const

/** A student's account menu, as each setting draws it; the current one is marked Now. */
function Preview({ on }: { on: boolean }) {
  const { t } = useTranslation('settings')
  return (
    <section aria-labelledby="student-photos-preview">
      <h2 id="student-photos-preview" className="ef-hig-section-header m-0 px-4 pb-1.5 font-semibold">{t('studentPhotos.preview.title')}</h2>
      <div role="img" aria-label={t('studentPhotos.preview.alt')} className="grid gap-3">
        {[false, true].map((withRow) => (
          <div key={String(withRow)} aria-hidden="true">
            <p className="mx-1 mb-1.5 mt-0 flex items-center gap-2 text-footnote font-semibold text-text-secondary">
              {t(withRow ? 'studentPhotos.on' : 'studentPhotos.off')}
              {withRow === on && <span className="rounded-full bg-background-tertiary px-2 text-xs text-text-primary">{t('studentPhotos.preview.now')}</span>}
            </p>
            <ul className={`m-0 list-none rounded-2xl border border-separator bg-background-secondary p-2 ${withRow === on ? '' : 'border-dashed'}`}>
              {withRow && (
                <li className="flex min-h-9 items-center gap-2.5 rounded-lg px-2 text-sm font-semibold text-text-primary ring-2 ring-inset ring-[rgb(var(--tint))]">
                  <Camera className="h-4 w-4 flex-none" />
                  <span className="min-w-0 flex-1">{t('yourPicture.title')}</span>
                  <span className="text-footnote font-normal text-text-secondary">{t('studentPhotos.preview.addOwn')}</span>
                </li>
              )}
              {MENU_ROWS.map(([row, Icon]) => (
                <li key={row} className={`flex min-h-9 items-center gap-2.5 px-2 text-sm ${row === 'signOut' ? 'text-state-danger-fg' : 'text-text-primary'}`}>
                  <Icon className={`h-4 w-4 flex-none ${row === 'signOut' ? '' : 'text-text-secondary'}`} />
                  {t(`studentPhotos.preview.${row}`)}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  )
}

function WhoAdds({ on }: { on: boolean }) {
  const { t } = useTranslation('settings')
  const rows: [string, LucideIcon, string][] = [
    ['office', Building2, t('studentPhotos.who.always')],
    ['teens', UserRound, t(on ? 'studentPhotos.on' : 'studentPhotos.off')],
    ['under13', Users, t('studentPhotos.who.officeOnly')],
  ]
  return (
    <section aria-labelledby="student-photos-who" className="mb-6">
      <h2 id="student-photos-who" className="ef-hig-section-header m-0 px-4 pb-1.5 font-semibold">{t('studentPhotos.who.title')}</h2>
      {/* Not ListRow: the drawing's larger tile, and a help line that wraps instead of truncating (kit .sph-who). */}
      <ul className="m-0 list-none divide-y divide-separator overflow-hidden rounded-xl bg-background-secondary p-0">
        {rows.map(([who, Icon, value]) => (
          <li key={who} className="flex items-center gap-3 px-4 py-2">
            <span className="grid h-10 w-10 flex-none place-items-center rounded-lg bg-background-tertiary text-text-secondary">
              <Icon className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-base font-medium leading-5.5 text-text-primary">{t(`studentPhotos.who.${who}`)}</span>
              <span className="block text-footnote leading-4.5 text-text-secondary">{t(`studentPhotos.who.${who}Help`)}</span>
            </span>
            <span className="whitespace-nowrap text-sm leading-5 text-text-secondary">{value}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

function WhichShows() {
  const { t } = useTranslation('settings')
  const steps = [
    ['own', Camera],
    ['school', Building2],
    ['initials', UserRound],
  ] as const
  return (
    <section aria-labelledby="student-photos-which">
      <h2 id="student-photos-which" className="ef-hig-section-header m-0 px-4 pb-1.5 font-semibold">{t('studentPhotos.which.title')}</h2>
      <div className="rounded-xl bg-background-secondary p-4">
        <ol className="m-0 grid list-none gap-2.5 p-0 md:grid-cols-3 md:gap-2">
          {steps.map(([step, Icon]) => (
            <li key={step} className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-background-tertiary text-text-secondary">
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold leading-5 text-text-primary">{t(`studentPhotos.which.${step}`)}</span>
                <span className="block text-footnote leading-4.5 text-text-secondary">{t(`studentPhotos.which.${step}Help`)}</span>
              </span>
            </li>
          ))}
        </ol>
        <p className="mb-0 mt-3.5 border-t border-separator pt-3 text-sm leading-5 text-text-secondary">{t('studentPhotos.which.foot')}</p>
      </div>
    </section>
  )
}
