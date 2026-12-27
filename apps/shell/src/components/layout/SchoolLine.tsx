/**
 * With several schools, the school's name under a page's title opens the list
 * of schools (kit `schoolLine`): a sheet on a phone, a menu on an iPad. A
 * desktop names the school in the sidebar, so the line is not drawn there.
 * `plain` is the Finance drawing's line (kit `.f-school`): the name alone, which
 * opens the same list.
 */
import { useState } from 'react'
import { Menu, MenuButton } from '@headlessui/react'
import { ChevronDown } from 'lucide-react'
import { Sheet, cn, useIsPhone } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { useRouterState } from '@tanstack/react-router'
import { localDigits } from '@edforge/date-utils'
import { v2FrameOn } from '../../config/nav-v2'
import { isSchoolsHub } from '../schools/hub'
import { useSchoolChoices } from '../../hooks/useSchoolChoices'
import { SchoolChoiceList, SchoolMenuPanel } from './SchoolSwitcher'

const LINE =
  'max-w-full items-center self-start border-0 bg-transparent p-0 text-phone-subhead text-[rgb(var(--text-secondary))] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--border-focus))]'
const SWITCH = 'min-h-8 gap-1 leading-5'
// The plain line's words stand 4px under the page's own line. Its box is 24px, taken out of that space, and the target reaches 44px.
const PLAIN = 'relative -mb-px mt-0.75 min-h-6 leading-5.5 after:absolute after:inset-x-0 after:-inset-y-2.5'

export function SchoolLine({ plain = false }: { plain?: boolean }) {
  const { t: tNav, i18n } = useTranslation('nav')
  const { schools, activeSchool, isTenantAdmin } = useSchoolChoices()
  // On All schools the line stands for the group, not the school last opened.
  const onHub = useRouterState({ select: (s) => isSchoolsHub(s.location.pathname) }) && isTenantAdmin && v2FrameOn()
  const phone = useIsPhone()
  const [open, setOpen] = useState(false)
  if (schools.length < 2 || !activeSchool) return null
  // The school's own name, as the line reads it (kit `schoolLine`): what it opens is said by the list it opens.
  const name = (
    <>
      <span className="min-w-0 truncate">{onHub ? tNav('schoolSwitcher.schoolCount', { count: schools.length, n: localDigits(schools.length, i18n.language) }) : activeSchool.name}</span>
      {!plain && <ChevronDown aria-hidden="true" className="h-4.5 w-4.5 flex-none" />}
    </>
  )
  if (!phone) {
    return (
      <Menu>
        <MenuButton className={cn('hidden touch:flex', LINE, plain ? PLAIN : cn('mt-0.5', SWITCH))}>{name}</MenuButton>
        <SchoolMenuPanel label={tNav('schoolSwitcher.label', { school: onHub ? tNav('schoolSwitcher.allSchools') : activeSchool.name })} />
      </Menu>
    )
  }
  return (
    <>
      <button type="button" aria-haspopup="dialog" onClick={() => setOpen(true)} className={cn('inline-flex', LINE, plain ? PLAIN : cn('-mt-0.5', SWITCH))}>
        {name}
      </button>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={tNav('schoolSwitcher.switch')}
        description={tNav('schoolSwitcher.schoolCount', { count: schools.length, n: localDigits(schools.length, i18n.language) })}
        padded={false}
        closeOnBack
      >
        <SchoolChoiceList asMenu={false} onDone={() => setOpen(false)} />
      </Sheet>
    </>
  )
}
