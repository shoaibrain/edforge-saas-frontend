# V1 close-out — rollout and rollback

How the V1 UI/UX close-out reaches production, how it is checked once it is
there, and how it is taken back if it has to be. Ticket S14-08 (#967) of
sprint S14 (#798).

The close-out ships as **one merge** of the integration branch's draft PR
into `main`. There is no feature flag: every route, word and screen in the
branch goes live together, so the rollback is one revert.

## 1. Before the merge

All of these hold on the PR's last commit. The owner checks the list; nobody
else merges.

- [ ] Cloud Build `fe-pr-full-suite` is green (unit, component, e2e).
- [ ] The Vercel preview of the PR is green and opens signed out.
- [ ] `pnpm turbo typecheck && pnpm turbo lint && pnpm vitest run` is green.
- [ ] `PLAYWRIGHT_START_SERVER=1 pnpm test:e2e:smoke` is green.
- [ ] `e2e/request-budgets.json` is no higher than at the production
      baseline (#782): no new request wave.
- [ ] The S14 final crawl table (#969) is posted on the PR.
- [ ] The operator notes ([OPERATOR-NOTES.md](OPERATOR-NOTES.md)) are ready to
      send to school operators in English and Nepali.
- [ ] A quiet window is picked: outside school hours in Nepal (before 09:00
      or after 17:00 NPT), and not on a fee-collection day.

## 2. The merge and the deploy

1. The owner merges the PR into `main`. A merge commit, not a squash, so
   the sprint history and tags (`v1-closeout-sN`) stay readable and the
   revert in §4 is one commit.
2. The **Deployer session** deploys `main` to production through the usual
   Vercel production build. Nobody deploys by hand from a workstation.
3. The Deployer records in the PR: the merge SHA, the production deployment
   URL and the time. That merge SHA is the one §4 reverts.
4. The new build ships a new service worker (`/sw.js` carries the build id;
   `scripts/build-deploy.sh` fails the build if it does not). Open tabs pick
   it up on their next navigation and show the "update available" toast.

## 3. Production smoke after the merge

Run by the Deployer session **within 30 minutes of the deploy**, signed in
on the **internal-dev test tenant** only. Never sign in to a pilot school's
tenant or an operator tenant, and never change real data: open and read,
start a flow and cancel it.

Each row is checked at **375 px** (phone) and **1280 px** (desktop), in
**English and Nepali**, and once in dark mode. A row passes when the page
loads with its heading, shows real figures (no zeros standing in for
missing data, no spinner that never ends), and the console has no errors.

| # | Persona | Route | What to see |
| --- | --- | --- | --- |
| 1 | Admin | `/home` | Titled **Today**; the cards and Needs you load |
| 2 | Principal | `/home` | Today with attendance, fees and exams in order |
| 3 | Teacher | `/home` | Your classrooms and Up next; the dock shows Classes |
| 4 | Accountant | `/home` | Take a payment first, then Collected today and Late |
| 5 | Admin | `/academics/students` | The list loads every page; a row opens Quick look |
| 6 | Teacher | `/academics/classrooms` | Classrooms; one opens with its tabs |
| 7 | Principal | `/academics/exams` | Exams list; one exam opens |
| 8 | Accountant | `/finance` | Finance overview: Owed, Late, Paid so far, Previous dues apart |
| 9 | Accountant | `/finance/accounts` | Student accounts; a row opens the account |
| 10 | Accountant | `/finance/payments/record` | Take a payment opens; cancel without saving |
| 11 | Accountant | `/finance/payments` | Payments list; one receipt opens |
| 12 | Admin | `/people/staff` | Staff list; the Teachers filter (`?job=teacher`) works |
| 13 | Admin | `/people/attendance` | Staff attendance for today |
| 14 | Admin | `/settings/organization/access` | Users & access |
| 15 | Parent | `/home` | The portal home, unchanged in shape |
| 16 | Any | old links | `/academics/teachers`, `/settings/access`, `/finance/billing/invoices` land on their new pages (`apps/shell/src/router/legacy-redirects.ts`) |
| 17 | Any (phone) | account menu | **Install EdForge** shows on Android Chrome; iPhone shows the Add to Home Screen steps |
| 18 | Any | an edit form | Change a field, press Cancel: the in-app **Discard your changes?** asks (no browser popup); choose Keep editing |

The Deployer posts the table on the PR with a pass or fail per row and
screenshots of any failure. One failed row on rows 1–14 or 16 is a
**stop**: go to §4 unless the owner, told within the hour, decides a
fix-forward is safer.

## 4. Rollback

The owner decides; the Deployer carries it out.

1. **Revert the merge** on `main`:

   ```bash
   git revert -m 1 <merge-sha>
   ```

   Push it through the usual PR (it needs no review beyond the owner's)
   and let the Deployer deploy it like any `main` build.
2. **Retire the new service worker** so phones and installed apps stop
   serving the reverted build from cache. Deploy the reverted `main` once
   with **`SW_KILL=1`** set on the Vercel production build. That build's
   `/sw.js` deletes every EdForge cache, unregisters itself and reloads open
   tabs (`apps/shell/src/sw/worker.ts`, `startKillSwitch`; the build log
   says "SW_KILL=1: sw.js is the self-unregistering worker").
3. Leave the kill-switch build live for **at least 24 hours**, so that
   devices that open EdForge only once a day also pick it up.
4. Remove `SW_KILL` and deploy again. The normal worker comes back with
   the reverted build's id.
5. Run the §3 smoke again on the reverted build, and post the result.

The revert brings back the pre-close-out screens and words only. No backend
change ships in this PR, so no data needs to be rolled back.

To ship again later: revert the revert on a new branch, fix forward, and
start again at §1.

## 5. The first 48 hours

| Who | Watches | How often |
| --- | --- | --- |
| Owner | Messages and calls from school operators; decides fix-forward or rollback | As they come, all 48 h |
| Deployer session | The production deployment status and runtime errors; repeats the §3 smoke at +24 h and +48 h | At deploy, +24 h, +48 h |
| Build session | New issues labelled for V1; a fix-forward PR for anything small and clear, never on its own a merge | Twice a day |

What counts as a reason to roll back, rather than to fix forward:

- a signed-in page that does not load for a persona that used it before;
- a figure that disagrees with the same figure elsewhere (Owed, Late, Paid
  so far, Marked), or a figure shown as 0 where the server sent none;
- taking a payment or saving roll call fails;
- the installed app or a phone keeps serving an old or broken build after a
  reload.

A wording or layout slip that does not block work is fixed forward.

At **+48 h** the owner closes the watch with a comment on the PR: rolled
back, or stable.
