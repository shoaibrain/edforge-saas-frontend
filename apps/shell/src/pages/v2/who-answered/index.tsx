/**
 * Who answered. /messages/sent/$sendId is a form's answers; its `notice-board`
 * view, and /messages/sent with nothing chosen, are the notice board.
 */
import type { ReactElement } from 'react'
import { useParams, useRouterState } from '@tanstack/react-router'
import { NotFound } from '../../../components/layout/NotFound'
import { Answers } from './responses/Answers'
import { NoticeBoard } from './board/NoticeBoard'

export default function WhoAnsweredPage(): ReactElement {
  const view: string | null = useRouterState({ select: (s) => new URLSearchParams(s.location.searchStr).get('view') })
  const sendId = (useParams({ strict: false }) as { sendId?: string }).sendId ?? null
  if (view === 'notice-board' || (view === null && sendId === null)) return <NoticeBoard sendId={sendId} />
  if ((view === null || view === 'responses') && sendId !== null) return <Answers formId={sendId} />
  return <NotFound />
}
