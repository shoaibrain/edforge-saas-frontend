/**
 * A school's people tags and saved groups: who a notice or a form can be sent
 * to besides grades and classrooms. A tag counts the people holding it; a saved
 * group is counted again from its members each time it is read.
 */
import type { PeopleGroupListDto, PeopleGroupMembersDto, PeopleTagListDto } from '@aibrains/shared-types'
import { apiGet } from '../../index'
import { asStaff, seg, useKindRead, type Access, type Id } from './read'

const school = (schoolId: Id) => `/academics/schools/${seg(schoolId ?? '')}`

export const peopleGroupKeys = {
  tags: (schoolId: Id) => ['people-groups', schoolId, 'tags'] as const,
  groups: (schoolId: Id) => ['people-groups', schoolId, 'groups'] as const,
  members: (schoolId: Id, groupId: Id) => ['people-groups', schoolId, 'members', groupId] as const,
}

export function usePeopleTags(schoolId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: peopleGroupKeys.tags(schoolId),
    fetch: () => apiGet<PeopleTagListDto>(`${school(schoolId)}/tags`, undefined, asStaff),
    ready: !!schoolId, canRead,
  })
}

export function usePeopleGroups(schoolId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: peopleGroupKeys.groups(schoolId),
    fetch: () => apiGet<PeopleGroupListDto>(`${school(schoolId)}/groups`, undefined, asStaff),
    ready: !!schoolId, canRead,
  })
}

/** A saved group's members today; `total` is its live count. */
export function usePeopleGroupMembers(schoolId: Id, groupId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: peopleGroupKeys.members(schoolId, groupId),
    fetch: () => apiGet<PeopleGroupMembersDto>(`${school(schoolId)}/groups/${seg(groupId ?? '')}/members`, undefined, asStaff),
    ready: !!schoolId && !!groupId, canRead,
  })
}
