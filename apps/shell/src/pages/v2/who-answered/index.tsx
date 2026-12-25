/**
 * Who answered (/messages/sent and /messages/sent/$sendId). Its `notice-board`
 * view is the notice board; the form answers view is not built yet.
 */
import type { ReactElement } from 'react'
import { useParams, useRouterState } from '@tanstack/react-router'
import { NotFound } from '../../../components/layout/NotFound'
import { NoticeBoard } from './board/NoticeBoard'

export default function WhoAnsweredPage(): ReactElement {
  const view: string | null = useRouterState({ select: (s) => new URLSearchParams(s.location.searchStr).get('view') })
  const sendId = (useParams({ strict: false }) as { sendId?: string }).sendId ?? null
  if (view === 'notice-board' || (view === null && sendId === null)) return <NoticeBoard sendId={sendId} />
  return <NotFound />
}
