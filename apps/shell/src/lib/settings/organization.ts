import type { HierarchyNode } from '@aibrains/shared-types'

export interface SchoolGroup {
  id: string | null
  name: string
  schools: HierarchyNode[]
}

/** Districts under the authority (and under service centers), then schools linked to none. */
export function groupSchools(hierarchy: { sea: HierarchyNode | null; educationServiceCenters: HierarchyNode[]; unassigned: HierarchyNode[] } | undefined): SchoolGroup[] {
  if (!hierarchy) return []
  const groups: SchoolGroup[] = []
  const walk = (node: HierarchyNode) => {
    if (node.type === 'localEducationAgency') {
      groups.push({ id: node.id, name: node.name, schools: node.children.filter((c) => c.type === 'school') })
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
  if (direct.length > 0) groups.push({ id: null, name: '', schools: direct })
  return groups
}

