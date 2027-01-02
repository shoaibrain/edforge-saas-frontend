/**
 * Progress on a classroom with the stream on: the read-only view first, and
 * marks and the register once asked for, by a link or by an address that names
 * something in them. It stays there until the tab is left.
 */

import { useState } from 'react'
import { useSearch } from '@tanstack/react-router'
import type { SectionResponseDto } from '@aibrains/shared-types'
import type { ClassroomSearch } from '../../../lib/classroom-search'
import { ClassProgress } from './ClassProgress'
import { ProgressTab } from './ProgressTab'

export function ProgressView({ section, schoolId, closed }: { section: SectionResponseDto; schoolId: string; closed: boolean }) {
  const search = useSearch({ strict: false }) as ClassroomSearch & Record<string, unknown>
  const named = ['lens', 'focus', 'student', 'term', 'assessment', 'mode'].some((key) => !!search[key])
  const [asked, setAsked] = useState(false)
  if (named && !asked) setAsked(true)
  if (named || asked) return <ProgressTab section={section} closed={closed} />
  return <ClassProgress section={section} schoolId={schoolId} onTools={() => setAsked(true)} />
}
