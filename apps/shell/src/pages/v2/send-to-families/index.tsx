/**
 * Send to families (/messages/send). Its `notice` view, the default, is Write a notice; its
 * `form` view makes and publishes a family form (?form=<id> opens a saved one).
 */
import type { ReactElement } from 'react'
import { useRouterState } from '@tanstack/react-router'
import { NotFound } from '../../../components/layout/NotFound'
import { FormCompose } from './form/FormCompose'
import { NoticeCompose } from './notice/NoticeCompose'
import { units } from './roles'

export default function SendToFamiliesPage(): ReactElement {
  const view: string | null = useRouterState({ select: (s) => new URLSearchParams(s.location.searchStr).get('view') })
  if (view === 'form') return units['pending-forms-compose'].length ? <FormCompose /> : <NotFound />
  if (view !== null && view !== 'notice') return <NotFound />
  return (
    <div data-unit="final-notices-compose">
      <NoticeCompose />
    </div>
  )
}
