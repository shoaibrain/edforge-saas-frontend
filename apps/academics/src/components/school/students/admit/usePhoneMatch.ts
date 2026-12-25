/** The family behind a mobile number, and whether that number belongs to a parent marked no contact. */
import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { searchFamilies } from '../../../../services/academics.service'
import type { FamilySearchItem } from '../../../../types/wave1'

export const digits = (v: string) => v.replace(/\D/g, '')

/** One number written with or without a country code or a leading zero: the last 8 digits, or all of them when shorter. */
export function sameNumber(a: string, b: string): boolean {
  const x = digits(a)
  const y = digits(b)
  return !!x && !!y && (x.length < 8 || y.length < 8 ? x === y : x.slice(-8) === y.slice(-8))
}

export interface PhoneMatch {
  parent: string
  relationship: string
  /** That parent is marked no contact. */
  restricted: boolean
  /** Children of that family at school now. */
  children: number
  child: { studentId: string; firstName: string; lastName: string; gradeLevel?: string }
}

function phoneMatch(items: readonly FamilySearchItem[], phone: string): PhoneMatch | null {
  const q = digits(phone)
  for (const item of items) {
    if (!item.matchedOn.includes('guardian_phone')) continue
    const child = item.children.find((c) => c.status !== 'withdrawn') ?? item.children[0]
    const parent = item.guardians.find((g) => digits(g.phone ?? '').endsWith(q.slice(-7))) ?? item.guardians[0]
    if (!child || !parent) continue
    const relationship = parent.students.find((s) => s.studentId === child.studentId)?.relationship ?? 'guardian'
    return { parent: `${parent.firstName} ${parent.lastName}`, relationship, restricted: !!parent.contactRestricted, child, children: item.children.filter((c) => c.status !== 'withdrawn').length || 1 }
  }
  return null
}

/** Asked once the number is long enough to be one. */
export function usePhoneMatch(schoolId: string, phone: string) {
  const [settled, setSettled] = useState('')
  useEffect(() => {
    const id = setTimeout(() => setSettled(digits(phone).length >= 7 ? phone.trim() : ''), 400)
    return () => clearTimeout(id)
  }, [phone])
  const query = useQuery({
    queryKey: ['academics', 'family-by-phone', schoolId, settled],
    queryFn: () => searchFamilies(schoolId, { q: settled, limit: 5 }),
    enabled: !!schoolId && !!settled,
    staleTime: 60 * 1000,
    retry: false,
  })
  /** The answer is about the number in the box now, not one typed a moment ago. */
  const current = !!settled && settled === phone.trim()
  const items = current ? (query.data?.items ?? []) : []
  return {
    match: current ? phoneMatch(items, settled) : null,
    // Every family on the number, not only the one offered.
    restricted: items.some((item) => item.guardians.some((g) => g.contactRestricted && sameNumber(g.phone ?? '', settled))),
    asked: current && (query.isSuccess || query.isError),
    failed: current && query.isError,
  }
}
