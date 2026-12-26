# Agent persona logins (test tenant only)

Lets an agent sign in to the real app as any persona on the **test tenant**
(`dev-pabson-primary`) without a person typing a password, for API tests and for
Playwright runs against edforge.app or a Vercel preview.

Personas: `admin` (TenantAdmin), `principal`, `vice-principal`, `teacher`,
`accountant`, `staff`, `counselor`, `nurse`, `student`, `parent`. Each is a real
account whose email goes to the SES mailbox simulator (mail is discarded). The
school roles are held at the test school `QASARAS`.

## One secret

`EDFORGE_TEST_PERSONAS` holds `edfp2.<generation>.<region>.<clientId>.<seed>.<totp>`
(the first generation's `edfp1.<region>.<clientId>.<seed>.<totp>` still reads). Every
persona's password is derived from the seed (HMAC-SHA256), so a new persona never
needs a new secret. The admin also has an authenticator (TOTP) because
administrator sign-in requires one. Keep the variable in the cloud environment's
settings only: never in git, chat, issues, reports or project files.

## Guards

- Every sign-in is refused unless the ID token's `custom:tenantName` is in
  `TEST_TENANTS` and the email is an agent persona address.
- Nothing prints a password or a token. Tokens are cached as 0600 files under
  `$EDFORGE_PERSONA_CACHE` (default `$TMPDIR/edforge-personas`); browser sessions
  go to `e2e/.auth/` (gitignored).

## Use

```bash
node scripts/test-personas/login.mjs teacher            # token cache + e2e/.auth/live-teacher.json
node scripts/test-personas/login.mjs all --origin https://edforge.app --origin https://<preview>.vercel.app
node scripts/test-personas/api.mjs accountant GET /users/me
npx playwright test --project=chromium   # with test.use({ storageState: 'e2e/.auth/live-teacher.json' })
```

The network must reach `edforge.app`, `cognito-idp.<region>.amazonaws.com` and
any preview host.

### Vercel previews

Previews work like edforge.app: `login.mjs --origin https://<preview>.vercel.app`
and `api.mjs … --origin https://<preview>.vercel.app`. If Vercel Authentication
is ever turned on for the project, also set `VERCEL_AUTOMATION_BYPASS_SECRET`
(Vercel project → Settings → Deployment Protection → Protection Bypass for
Automation); the scripts then add Vercel's bypass cookie and header. Keep it in
the cloud environment's settings only.

## Set up or reset

1. In a browser tab signed in to edforge.app as a test-tenant admin, run the
   output of `node scripts/test-personas/bootstrap-snippet.mjs` as a page script.
   It refuses any non-test tenant and makes a new generation of all ten
   accounts (emails `success+edf-agent-<generation>-<persona>@…`). The admin gets
   an authenticator. Once the key is complete, it is downloaded as
   `edforge-test-personas-<generation>.txt`, the only hand-over. The script
   then checks every sign-in, admin's authenticator included, and deactivates
   the agent accounts of earlier generations, but only if all ten passed.
   Progress without secrets is kept in `window.__edfReset`.
2. Paste the file's line over `EDFORGE_TEST_PERSONAS` in the cloud
   environment, then delete the file.

To add a persona later, add it to `PERSONAS` in `lib.mjs` and run
`node scripts/test-personas/provision.mjs`.

## Seed the test school

`seed.mjs` adds the persona roles and a small set of made-up records at the test
school `DPPSW`, beside what is already there: two sections, students for the
edge cases (two children of one parent, a restricted guardian, a possible
duplicate, one who left, late, part-paid and paid bills), attendance from the day each student is seated and
leave in each state. It creates no account.
The teacher's own leave requests are held by their staff record, which belongs
to `QASARAS`, the same test tenant.

```bash
node scripts/test-personas/seed.mjs           # dry run: reads, lists what it would write
node scripts/test-personas/seed.mjs --apply   # writes; refuses unless both test sinks are on
```

Records are marked by the `EDFT-` student number and "Test seed" names, and
every email goes to the SES simulator. A second run adds only what is missing
and the newer attendance days.
The API takes no mark from before a seat, so attendance history builds up as
the seed is run on later school days. Once the backend can correct a begin date,
`--history` moves each seeded seat back three months (two students join a month
back) and marks the days since.

`--wide` is the second round, run after the first: ten staff records without
logins, 60 students in grades 6 to 10 with two classes each, attendance, bills paid, part paid, due and late, waiting leave requests and
calendar entries. The staff are `EDFT-S..`, the students `EDFT-1..`.
