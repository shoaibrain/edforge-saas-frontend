import type { HierarchyNode } from '@aibrains/shared-types'

export interface OrgSchool {
  id: string
  name: string
}

export interface SchoolGroup {
  id: string | null
  name: string
  schools: OrgSchool[]
  /** False for a district the server marked Inactive or Closed (a delete marks it Inactive, rule 6). */
  active: boolean
}

export interface GroupedSchools {
  groups: SchoolGroup[]
  /** Schools linked to a district the hierarchy didn't return (BA9, BA16): listed under "No district". */
  districtNotReturned: number
}

type Hierarchy = { sea: HierarchyNode | null; educationServiceCenters: HierarchyNode[]; unassigned: HierarchyNode[] }

const RETIRED = new Set(['Inactive', 'Closed'])

/**
 * The Organization list (W2). Schools come from `GET /schools` (the same list
 * as Settings home and the switcher), so no school disappears; the hierarchy
 * only names the districts. A school goes under its `localEducationAgencyId`,
 * or the district the hierarchy puts it under; one whose district isn't
 * returned goes under "No district" and is counted for a note. Schools the
 * hierarchy lists but the school list doesn't (a list capped at one page) are
 * kept too. A deleted district (Inactive) is dropped when nothing is linked to
 * it, and kept, marked inactive, while schools still are. Districts with
 * schools come first, then "No district", then empty districts.
 */
export function groupSchools(
  hierarchy: Hierarchy | undefined,
  schools: readonly (OrgSchool & { localEducationAgencyId?: string | null })[],
): GroupedSchools {
  const districts = new Map<string, { name: string; active: boolean }>()
  const parentOf = new Map<string, string>()
  const fromTree: OrgSchool[] = []
  const walk = (node: HierarchyNode) => {
    if (node.type === 'localEducationAgency') {
      districts.set(node.id, { name: node.name, active: !RETIRED.has(node.status) })
      for (const c of node.children ?? []) if (c.type === 'school') parentOf.set(c.id, node.id)
    }
    for (const c of node.children ?? []) {
      if (c.type === 'school') fromTree.push({ id: c.id, name: c.name })
      else walk(c)
    }
  }
  if (hierarchy?.sea) walk(hierarchy.sea)
  // A reply without its lists (empty ones left out) groups what it has instead of crashing the page.
  ;(hierarchy?.educationServiceCenters ?? []).forEach(walk)
  ;(hierarchy?.unassigned ?? []).forEach((s) => fromTree.push({ id: s.id, name: s.name }))

  const all = new Map<string, OrgSchool & { localEducationAgencyId?: string | null }>()
  for (const s of fromTree) all.set(s.id, s)
  for (const s of schools) all.set(s.id, s)

  const byDistrict = new Map<string, OrgSchool[]>()
  const none: OrgSchool[] = []
  let districtNotReturned = 0
  for (const s of all.values()) {
    const lea = s.localEducationAgencyId || parentOf.get(s.id)
    if (lea && districts.has(lea)) {
      byDistrict.set(lea, [...(byDistrict.get(lea) ?? []), { id: s.id, name: s.name }])
    } else {
      if (lea) districtNotReturned++
      none.push({ id: s.id, name: s.name })
    }
  }

  const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name)
  const held: SchoolGroup[] = []
  const empty: SchoolGroup[] = []
  for (const [id, d] of districts) {
    const list = (byDistrict.get(id) ?? []).sort(byName)
    if (list.length > 0) held.push({ id, name: d.name, schools: list, active: d.active })
    else if (d.active) empty.push({ id, name: d.name, schools: list, active: d.active })
  }
  // Districts with schools, then the schools with none, then empty districts last (SH-09).
  const groups = held.sort(byName)
  if (none.length > 0) groups.push({ id: null, name: '', schools: none.sort(byName), active: true })
  groups.push(...empty.sort(byName))
  return { groups, districtNotReturned }
}
