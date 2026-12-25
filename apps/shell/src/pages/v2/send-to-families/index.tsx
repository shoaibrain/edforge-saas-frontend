/**
 * Send to families (/messages/send). Its `notice` view, the default, is Write a notice; the
 * form view (`pending-forms-compose`) is the Families lane's and not built yet.
 */
import type { ReactElement } from 'react'
import { useRouterState } from '@tanstack/react-router'
import { NotFound } from '../../../components/layout/NotFound'
import { NoticeCompose } from './notice/NoticeCompose'

export default function SendToFamiliesPage(): ReactElement {
  const view: string | null = useRouterState({ select: (s) => new URLSearchParams(s.location.searchStr).get('view') })
  return view === null || view === 'notice' ? <NoticeCompose /> : <NotFound />
}
