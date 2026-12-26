/**
 * A place's route: its v2 page when v2Frame is on and the page is built for
 * the signed-in role (pages/v2/<place>), else the page it had before. The
 * router's own pending boundary covers the lazy load, as for any route.
 */
import { useAssigned } from '../../config/place-assignments'
import { useEffect } from 'react'
import { useRouterState, type RouteComponent } from '@tanstack/react-router'
import { useAuthStore } from '../../stores/auth.store'
import { useAppStore } from '../../stores/app.store'
import { v2FrameOn, v2Role } from '../../config/nav-v2'
import { loadV2Page, v2PageFor, wirePlace, type V2PageSource } from '../../config/nav-v2-pages'

/**
 * `draws` narrows the v2 page to the addresses it has a view for (the timetable's cover sheet before the
 * whole-school view exists): any other address is the page it had before.
 */
export function placePage(place: string, Before: RouteComponent, source?: V2PageSource, draws?: (search: string) => boolean): RouteComponent {
  wirePlace(place)
  // Chosen once per route, so a route without `draws` never reads the address.
  const useDrawn = draws ? () => draws(useRouterState({ select: (st) => st.location.searchStr })) : () => true
  function PlacePage() {
    const user = useAuthStore((s) => s.user)
    const schoolId = useAppStore((s) => s.activeSchoolId)
    const drawn = useDrawn()
    // A tenant admin has a role before a school is chosen or exists; a v2 page is one school's.
    useAssigned()
    const role = v2FrameOn() && schoolId && drawn ? v2Role(user, schoolId) : null
    const Page = role ? v2PageFor(place, role, source) : null
    // The design gate proves a switched-off unit is drawn by the old page from this mark.
    useEffect(() => {
      if (!Page) return
      document.documentElement.dataset.v2Place = place
      return () => {
        delete document.documentElement.dataset.v2Place
      }
    }, [Page])
    return Page ? <Page /> : <Before />
  }
  PlacePage.displayName = `PlacePage(${place})`
  // The router preloads this on a navigation, a hover or a dock press. Only the page the person will
  // see is fetched: preloading `Before` for everyone downloaded both pages.
  async function preload() {
    const user = useAuthStore.getState().user
    const schoolId = useAppStore.getState().activeSchoolId
    if (!v2FrameOn()) return void (await Before.preload?.())
    // On a cold start the school, or the person's job at it, may not be known yet. Fetch nothing
    // then: whichever page renders loads itself.
    const role = schoolId ? v2Role(user, schoolId) : null
    if (!role) return
    await (loadV2Page(place, role, source) ?? Before.preload?.())
  }
  return Object.assign(PlacePage, { preload })
}
