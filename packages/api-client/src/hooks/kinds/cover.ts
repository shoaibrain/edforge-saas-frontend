/**
 * What the Cover a class sheet does to an offer beyond the published contract
 * (#2392): the reads and the ask itself are in `section.ts`.
 */
import { apiPatch } from '../../index'
import { metaFor, seg, useKindWrite, withSchool, type Id } from './read'
import type { CoverOffer, CoverOfferAction } from './unpublished'

/** Accept, withdraw, assign, release or ask again on one offer. */
export function useCoverOfferAction(schoolId: Id) {
  return useKindWrite(({ offerId, ...body }: CoverOfferAction & { offerId: string }) => apiPatch<CoverOffer>(withSchool(`/academics/cover-offers/${seg(offerId)}`, schoolId ?? ''), body, metaFor()), [['sections']])
}

export type { CoverFree, CoverFreeStaff, CoverOffer, CoverOfferAction, CoverOffers, CoverPeriod, CoverSignInSource, CreateCoverOffer } from './unpublished'
