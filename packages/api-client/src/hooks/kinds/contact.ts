/**
 * Contact: the people a school calls about a student. One person can be a
 * contact for several students; a family groups the students who share them.
 */
import type {
  ContactListPageDto,
  ContactListQueryDto,
  ContactResponseDto,
  FamilyListResponseDto,
  FamilyMemberDto,
  FamilyResponseDto,
  LinkSharedContactDto,
  SharedContactResponseDto,
  UpdateFamilyDto,
  UpdateSharedContactDto,
} from '@aibrains/shared-types'
import { apiGet, apiPatch, apiPost } from '../../index'
import { asStaff, given, seg, useKindPages, useKindRead, useKindWrite, type Access, type Id } from './read'
import { useSettledQuery, useSettledTerm } from '../../settled-term'

export type ContactQuery = Pick<ContactListQueryDto, 'search' | 'familyId' | 'missingPhone' | 'portalLink' | 'limit'>

export const contactKindKeys = {
  list: (schoolId: Id, query: ContactQuery) => ['contacts', 'pages', schoolId, query] as const,
  record: (schoolId: Id, contactId: Id) => ['contacts', 'record', schoolId, contactId] as const,
  families: (schoolId: Id, namePrefix?: string) => ['families', 'pages', schoolId, namePrefix ?? null] as const,
  family: (schoolId: Id, familyId: Id, part: 'family' | 'members') => ['families', 'record', schoolId, familyId, part] as const,
}

const touched = [['contacts'], ['families'], ['students']]
const contacts = (schoolId: Id) => `/academics/schools/${seg(schoolId ?? '')}/contacts`
const families = (schoolId: Id) => `/academics/schools/${seg(schoolId ?? '')}/families`

export function useContactList(schoolId: Id, query: ContactQuery = {}, { canRead }: Access = {}) {
  const { query: asked, hold } = useSettledQuery(query)
  return useKindPages({
    queryKey: contactKindKeys.list(schoolId, asked),
    fetch: (cursor) => apiGet<ContactListPageDto>(contacts(schoolId), given({ ...asked, cursor }), asStaff),
    ready: !!schoolId && !hold, canRead,
  })
}

export function useContactRecord(schoolId: Id, contactId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: contactKindKeys.record(schoolId, contactId),
    fetch: () => apiGet<ContactResponseDto>(`${contacts(schoolId)}/${seg(contactId ?? '')}`, undefined, asStaff),
    ready: !!schoolId && !!contactId, canRead,
  })
}

/** Links a contact the school already has to another student, or adds a new one. */
export function useLinkContact(schoolId: Id) {
  return useKindWrite((body: LinkSharedContactDto) => apiPost<SharedContactResponseDto>(contacts(schoolId), body, asStaff), touched)
}

/** Saves a contact once, for every student who shares them. */
export function useSaveContact(schoolId: Id) {
  return useKindWrite(({ contactId, ...body }: UpdateSharedContactDto & { contactId: string }) => apiPatch<SharedContactResponseDto>(`${contacts(schoolId)}/${seg(contactId)}`, body, asStaff), touched)
}

/** Families by name. How many have a child enrolled is edforge #2404. */
export function useFamilyList(schoolId: Id, { namePrefix, canRead }: Access & { namePrefix?: string } = {}) {
  const prefix = useSettledTerm(namePrefix)
  const asked = prefix.term || undefined
  return useKindPages({
    queryKey: contactKindKeys.families(schoolId, asked),
    fetch: (cursor) => apiGet<FamilyListResponseDto>(families(schoolId), given({ namePrefix: asked, includeMembers: true, cursor }), asStaff),
    ready: !!schoolId && !(prefix.pending && !asked), canRead,
  })
}

export function useFamilyRecord(schoolId: Id, familyId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: contactKindKeys.family(schoolId, familyId, 'family'),
    fetch: () => apiGet<FamilyResponseDto>(`${families(schoolId)}/${seg(familyId ?? '')}`, undefined, asStaff),
    ready: !!schoolId && !!familyId, canRead,
  })
}

export function useFamilyMembers(schoolId: Id, familyId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: contactKindKeys.family(schoolId, familyId, 'members'),
    fetch: async () => (await apiGet<{ items: FamilyMemberDto[] }>(`${families(schoolId)}/${seg(familyId ?? '')}/members`, undefined, asStaff)).items,
    ready: !!schoolId && !!familyId, canRead,
  })
}

export function useSaveFamily(schoolId: Id) {
  return useKindWrite(({ familyId, ...body }: UpdateFamilyDto & { familyId: string }) => apiPatch<FamilyResponseDto>(`${families(schoolId)}/${seg(familyId)}`, body, asStaff), touched)
}
