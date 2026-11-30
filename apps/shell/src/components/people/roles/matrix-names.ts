import { useTranslation } from '@edforge/i18n'
import { humanize } from '@/lib/role-matrix'

/** Resource, action and area names in words; the regulator's resource reads "Government reporting" (D3). */
export function useMatrixNames() {
  const { t } = useTranslation('settings')
  return {
    resource: (r: string) => t(`rolesPage.resources.${r}`, { defaultValue: humanize(r) }),
    action: (a: string) => t(`rolesPage.actions.${a}`, { defaultValue: humanize(a) }),
    category: (c: string) => t(`rolesPage.categories.${c}`, { defaultValue: humanize(c) }),
  }
}
