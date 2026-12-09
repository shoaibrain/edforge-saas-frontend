/**
 * T2b Your school (#717 plan A2, spec §11.16): a one-school admin's view of
 * the school, opened from Today's title. It shows what exists now: who the
 * school is, how far its set-up has come (the activation checks the server
 * enforces) and the way to add a second branch, which turns this screen into
 * the Schools hub. Last year's figures, family reach and schools like yours
 * wait for the backend (plan §5.1).
 */
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import type { School } from '@edforge/types'
import { GroupedList, ListRow, MobilePageFrame, Ring } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { localDigits } from '@edforge/date-utils'
import { tenantService } from '../../../services/tenant.service'
import { Monogram } from '../../layout/SchoolSwitcher'
import { logoOf } from '../../../lib/school-logo'

export function OneSchool({ school }: { school: School }) {
  const { t, i18n } = useTranslation('dashboard')
  const { t: tNav } = useTranslation('nav')
  const navigate = useNavigate()
  const num = (n: number) => localDigits(n, i18n.language)
  const requirements = useQuery({
    queryKey: ['activationRequirements', school.id],
    queryFn: () => tenantService.getActivationRequirements(school.id),
    staleTime: 30 * 1000,
  })
  const steps = requirements.data?.requirements ?? []
  const done = steps.filter((r) => r.met).length
  const go = (to: string) => () => void navigate({ href: to })

  return (
    <MobilePageFrame
      chrome="pushed"
      title={school.name}
      subtitle={school.code ? t('phone.school.code', { code: school.code }) : undefined}
      leading={<Monogram name={school.name} logoUrl={logoOf(school)} className="h-14 w-14 rounded-2xl text-lg" />}
      back={{ label: tNav('phoneTabs.today'), href: '/home', onPress: go('/home') }}
      trailing={
        <a
          href="/settings/school"
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey) return
            e.preventDefault()
            go('/settings/school')()
          }}
          className="flex h-11 items-center rounded-lg px-2 text-base font-medium text-[rgb(var(--tint))] no-underline"
        >
          {t('phone.school.settings')}
        </a>
      }
    >
      <GroupedList aria-label={school.name}>
        {steps.length > 0 && (
          <ListRow
            leading={<Ring percentage={(done / steps.length) * 100} size={32} strokeWidth={4} tone="neutral" />}
            title={t('phone.school.setUp', { done: num(done), total: num(steps.length) })}
            subtitle={done < steps.length ? t('phone.school.setUpSub') : undefined}
            href="/settings/school"
            onPress={go('/settings/school')}
          />
        )}
        <ListRow
          icon={Plus}
          title={t('phone.school.secondBranch')}
          subtitle={t('phone.school.secondBranchSub')}
          href="/settings/organization/schools/new"
          onPress={go('/settings/organization/schools/new')}
        />
      </GroupedList>
    </MobilePageFrame>
  )
}
