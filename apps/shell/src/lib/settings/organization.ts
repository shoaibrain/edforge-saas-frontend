import type { HierarchyNode } from '@aibrains/shared-types'

export interface SchoolGroup {
  id: string | null
  name: string
  schools: HierarchyNode[]
  /** False for a district the server marked Inactive or Closed (a delete marks it Inactive, rule 6). */
  active: boolean
}

const RETIRED = new Set(['Inactive', 'Closed'])

/**
 * Districts under the authority (and under service centers), then schools
 * linked to none. A deleted district stays in the server's tree as Inactive:
 * it is dropped when no school is linked to it, and kept (marked inactive)
 * while schools still are, so those schools don't vanish from the list.
 */
export function groupSchools(hierarchy: { sea: HierarchyNode | null; educationServiceCenters: HierarchyNode[]; unassigned: HierarchyNode[] } | undefined): SchoolGroup[] {
  if (!hierarchy) return []
  const groups: SchoolGroup[] = []
  const walk = (node: HierarchyNode) => {
    if (node.type === 'localEducationAgency') {
      const schools = node.children.filter((c) => c.type === 'school')
      const active = !RETIRED.has(node.status)
      if (active || schools.length > 0) groups.push({ id: node.id, name: node.name, schools, active })
    }
    node.children.forEach((c) => c.type !== 'school' && walk(c))
  }
  if (hierarchy.sea) walk(hierarchy.sea)
  hierarchy.educationServiceCenters.forEach(walk)
  const direct = [
    ...(hierarchy.sea?.children.filter((c) => c.type === 'school') ?? []),
    ...hierarchy.unassigned,
  ]
  groups.sort((a, b) => a.name.localeCompare(b.name))
  if (direct.length > 0) groups.push({ id: null, name: '', schools: direct, active: true })
  return groups
}

