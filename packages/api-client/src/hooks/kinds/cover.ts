/**
 * Cover a class (#2392, edforge PR 2461, backend release 2): who is free in one
 * class's period today, the day's cover offers, and asking or giving the period to
 * a teacher. Behind `acadCoverOffers`; until the server has the route a 404 reads `off`.
 */
import { apiGet, apiPatch, apiPost } from '../../index'
import { metaFor, seg, useKindRead, useKindWrite, withSchool, type Access, type Id } from './read'
import type { CoverFree, CoverOffer, CoverOfferAction, CoverOffers, CreateCoverOffer } from './unpublished'

const COVER = '/academics/cover-offers'

export const coverKeys = {
  all: (schoolId: Id) => ['cover-offers', schoolId] as const,
  free: (schoolId: Id, sectionId: Id, classPeriodId: Id) => ['cover-offers', schoolId, 'free', sectionId, classPeriodId] as const,
  day: (schoolId: Id) => ['cover-offers', schoolId, 'day'] as const,
}

/** The teachers free in this class's period today (leaders). */
export function useCoverFree(schoolId: Id, sectionId: Id, classPeriodId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: coverKeys.free(schoolId, sectionId, classPeriodId),
    fetch: () => apiGet<CoverFree>(COVER, { schoolId, view: 'free', sectionId, classPeriodId }, metaFor()),
    ready: !!schoolId && !!sectionId && !!classPeriodId, feature: 'acadCoverOffers', canRead, awaitsRelease: true,
  })
}

/** Today's offers: a leader's are every offer, anyone else's the ones made to them. */
export function useCoverOffers(schoolId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: coverKeys.day(schoolId),
    fetch: () => apiGet<CoverOffers>(COVER, { schoolId }, metaFor()),
    ready: !!schoolId, feature: 'acadCoverOffers', canRead, awaitsRelease: true,
  })
}

const touched = (schoolId: Id) => [coverKeys.all(schoolId), ['sections', 'timetable']]

/** Ask one or more free teachers to take the period, or (`assign`) give it to one at once. */
export function useOfferCover(schoolId: Id) {
  return useKindWrite((body: Omit<CreateCoverOffer, 'schoolId'>) => apiPost<CoverOffer>(COVER, { ...body, schoolId: schoolId ?? '' }, metaFor()), touched(schoolId))
}

/** Accept, withdraw, assign, release or ask again on one offer. */
export function useCoverOfferAction(schoolId: Id) {
  return useKindWrite(({ offerId, ...body }: CoverOfferAction & { offerId: string }) => apiPatch<CoverOffer>(withSchool(`${COVER}/${seg(offerId)}`, schoolId ?? ''), body, metaFor()), touched(schoolId))
}

export type { CoverFree, CoverFreeStaff, CoverOffer, CoverOfferAction, CoverOffers, CoverPeriod, CoverSignInSource, CreateCoverOffer } from './unpublished'
