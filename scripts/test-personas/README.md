# Agent persona logins (test tenant only)

Lets an agent sign in to the real app as any persona on the **test tenant**
(`dev-pabson-primary`) without a person typing a password, for API tests and for
Playwright runs against edforge.app or a Vercel preview.

Personas: `admin` (TenantAdmin), `principal`, `vice-principal`, `teacher`,
`accountant`, `staff`, `counselor`, `nurse`, `student`, `parent`. Each is a real
account whose email goes to the SES mailbox simulator (mail is discarded). The
school roles are held at the test school `QASARAS`.

## One secret

`EDFORGE_TEST_PERSONAS` holds `edfp1.<region>.<clientId>.<seed>.<totp>`. Every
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

## Set up or rotate (once)

1. In a browser tab signed in to edforge.app as a test-tenant admin, run the
   output of `node scripts/test-personas/bootstrap-snippet.mjs` as a page script.
   It refuses any non-test tenant, creates the agent admin and the other
   personas, then downloads the bundle and shows a button that copies it.
2. Paste the bundle into the `EDFORGE_TEST_PERSONAS` variable of the cloud
   environment, then delete any downloaded copy.

Later persona additions: add them to `PERSONAS` in `lib.mjs` and run
`node scripts/test-personas/provision.mjs`. To rotate, deactivate the
`Agent Admin` account in People and run the bootstrap again. The other personas
keep their old passwords until they are deactivated and provisioned again.
