# Shell: real-world load on Nepal 4G and a mid-range Android phone

**Seed:** `e2e/tests/seed.spec.ts`

**Why:** the 2026-12-04 production spike (`docs/reviews/production-spike-2026-12-04.md`, item N-1) measured the waterfall only on fast Wi-Fi.
- **Static assets:** a cold first load is about 870 KB: 752 KB of compressed JS, which is 2.8 MB decoded.
- **API waves:** `/home` makes 17 requests in two chained waves. Data is complete at 3.27 s on Wi-Fi.
- **Estimate:** about 4.7 s on typical 4G and 8.3 s on weak 4G, before JS parse and execute time.

This plan replaces that estimate with measurements under emulated network and device constraints.

**Who runs it:** an agent with Playwright and CDP access: the `playwright-test` MCP or a spec. It must not run on the shared 8 GB workstation. Run it in CI or a sandbox, with `PLAYWRIGHT_CHROMIUM_PATH=/opt/pw-browsers/chromium`.

## Profiles

Apply through a CDP session on a Chromium page before navigation. Use `Network.emulateNetworkConditions` with `offline:false`, and `Emulation.setCPUThrottlingRate`. Set the viewport to 375×812, `deviceScaleFactor` 2, mobile and touch on.

| Profile | Down | Up | RTT | CPU slowdown | Basis |
|---|---|---|---|---|---|
| `wifi-baseline` | none | none | none | 1× | Spike baseline (desktop browser, fast Wi-Fi) |
| `np-4g-typical` | 10 Mbps | 3 Mbps | 150 ms | 4× | Nepal Telecom 145 ms / Ncell 172 ms latency (Speedchecker 2021); Ncell 17.2 Mbps average download (NTA 2022), rounded down for real-world variance |
| `np-4g-weak` | 2 Mbps | 0.75 Mbps | 300 ms | 6× | Patchy coverage reported 2026 (Kathmandu Post); outside the valley, evening load |

Sources are listed in the spike doc. HQ may tune the profiles; record any change here.

## Modes

- **A: mocked (deterministic, CI).**
  - Run the local or Vercel Preview build against `e2e/fixtures/network.ts`.
  - Add `page.route` delays that replay the production server times measured in the spike:
    - `users/me` 1.48 s
    - `security/sessions` 2.48 s
    - tenant 1.23 s
    - school configuration 1.19 s
    - other bootstrap calls 0.8–1.1 s
    - `attendance/overview` 0.68 s
    - `users` 0.73 s
    - finance summary 0.38 s
    - `attendance/alerts` 0.51 s
  - This isolates the frontend's share: bundle size, parse time and request chaining.
- **B: live, read-only, internal-dev test tenant only.**
  - The project has no non-prod environment, and the owner allows validation on the internal-dev test tenant.
  - This conflicts with the "never production" hard rule in `docs/testing/agent-e2e-guide.md`. HQ must confirm the exception before mode B runs.
  - Mode B: no form submits, no saves, no pilot tenant.

## Metrics per run

Record, for each URL × profile × cold/warm:
- **Navigation timing:** `responseStart`, `domContentLoadedEventEnd`, `loadEventEnd`.
- **Paint:** first-contentful-paint, and largest-contentful-paint from a `PerformanceObserver`.
- **App start:** the time the boot splash ("Loading EdForge") is removed.
- **Data visible:** the time the page's first data element is visible. For `/home` that is the hero heading; for list pages, the first row; for `/calendar`, today's cell.
- **Long tasks:** the total blocking time from `longtask` entries.
- **Resources:** compressed and decoded bytes by type (JS, CSS, font, API); the number of API requests; the start time of the second API wave.
- **Interaction:** for the attendance screen, the time from tapping Save until the toast appears.

**Cold** means a new browser context with no cache. **Warm** means a second navigation in the same context.

## URLs

`/home`, `/academics`, `/academics/classrooms`, `/academics/students`, `/academics/curriculum`, `/calendar`, `/people`, `/finance`, `/finance/invoices`, a classroom's `?tab=progress&mode=attendance` (opened only, no save in mode B).

### 1. Home

#### 1.1 Cold load on typical 4G meets the proposed budget
**Steps:**
1. Apply `np-4g-typical`; open a new context as TenantAdmin
2. Navigate to `/home`
3. Record every metric above
4. Verify the hero data is visible within **5.0 s** *(proposed budget; HQ to confirm)*

#### 1.2 Cold load on weak 4G is recorded
**Steps:**
1. Apply `np-4g-weak`; open a new context as TenantAdmin
2. Navigate to `/home` and record every metric
3. Verify the boot splash never shows for more than 10 s without visible progress *(proposed)*

#### 1.3 Warm navigation from the dock
**Steps:**
1. Apply `np-4g-typical`; load `/home` and wait for its data
2. Tap Academics, then People, then Finance in the dock
3. Record the time to visible data for each

### 2. Heavy lists

#### 2.1 Classrooms, Curriculum and Students on typical 4G
**Steps:**
1. Apply `np-4g-typical` and the 4× CPU slowdown
2. Open each URL cold; record the time to the first row, the total blocking time and the DOM node count
3. Note any page over 1,500 DOM nodes. The spike found 116 classroom cards with 464 links rendered at once, and Curriculum at 12,308 px

#### 2.2 Invoices first data
**Steps:**
1. Apply `np-4g-typical`; open `/finance/invoices` cold
2. Record the time to the first invoice row and the request chain. The spike saw a skeleton still showing at 3.5 s on Wi-Fi

### 3. Report

Write one table per profile, with rows for URLs and columns for metrics, cold and warm. Put the run's raw `performance` JSON next to it in `e2e/.mcp-artifacts/` (gitignored). Then post the tables on the tracking issue:
- Compare mode A with mode B to split frontend cost from server latency.
- Name the three largest contributors per page: bundle, parse, chained waves or server time.
- Never include tenant IDs, names or tokens.
