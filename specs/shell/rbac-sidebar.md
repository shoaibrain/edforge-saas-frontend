# Shell — RBAC sidebar matrix

**Seed:** `e2e/tests/seed.spec.ts` (per-role via `test.use({ role })`)

The home sidebar is the platform's RBAC contract with the operator: which
places each persona sees (P-4, S7-05), and which home flavor (persona places,
`home-student`, `home-parent`) they land on. Each staff role maps to a
persona whose places are pinned in the board's order
(`apps/shell/src/lib/persona-places.ts`); each place is then gated by the real
ABAC engine (`packages/abac/src/engine.ts` `can()`), so the spec still tracks
the permission matrix.

| Persona | Roles | Places (then gated by `can()`) |
|---------|-------|--------------------------------|
| admin | TenantAdmin | Today · Academics · People · Finance · Calendar · Settings |
| principal | Principal, VicePrincipal, Staff | Today · Academics · People · Calendar · Settings |
| teacher | Teacher, Counselor, Nurse | Today · Classrooms · Students · Calendar · Settings |
| accountant | Accountant | Today · Payments · Student accounts · Also in Finance (Invoices, Fee structures) · Settings |

### 1. Staff roles, at 1280 (sidebar) and 820 (icon rail)

For each of TenantAdmin, Principal, VicePrincipal, Teacher, Accountant,
Staff, Counselor, Nurse, at each width:

#### 1.x <Role> sees the persona's places, gated by ABAC, Today lit
**Steps:**
1. Navigate to `/home` as <Role>
2. Assert the nav's links are exactly the persona's places that `can(user,
   permission)` allows, in order, and Today is the current page

#### 1.y Inside a module and pushed screens
1. As TenantAdmin at `/academics/students`: "Back to Today", the heading
   Academics, Students lit, no Curriculum entry
2. As Teacher at `/academics/students`: Students lit, no "Back to Today"

### 2. Portal roles

#### 2.1 Student home is the student portal
**Steps:**
1. Navigate to `/home` as Student
2. Assert My Grades / My Attendance / My Schedule nav items are visible
3. Assert the admin module links (Academics, People, Finance) are absent

#### 2.2 Parent home is the family portal
**Steps:**
1. Navigate to `/home` as Parent
2. Assert Overview / Grades / Attendance / Schedule / Fee Payments nav items
   are visible
3. Assert the admin module links are absent

#### 2.3 Parent fee page lists the child's invoices with no Pay action (FIN-1.10) `@smoke`
**Steps:**
1. Mock the child list, one issued invoice, and an ENABLED payment gateway
   (before FIN-1.10 an enabled gateway alone made the page offer Pay)
2. Navigate to `/parent-portal/fees` as Parent
3. Assert the invoice is listed, no `Pay` button exists, and the page makes
   no `/payment-gateways` request

### 3. Finance URL is staff-only (FIN-1.11) `@smoke`

For every role (TenantAdmin, Principal, VicePrincipal, Teacher, Accountant,
Staff, Counselor, Nurse, Student, Parent):

#### 3.x <Role> typing /finance/invoices is let in or refused
**Steps:**
1. Navigate to `/finance/invoices` as <Role>
2. The allowlist is PINNED in the spec, not computed from `can()`, so a wrong
   grant in `permissions.ts` fails it. It mirrors the backend
   `FINANCE_STAFF_ROLES` plus TenantAdmin:

| Role | /finance |
|---|---|
| TenantAdmin, Principal, VicePrincipal, Accountant | the finance module renders (the invoices toolbar is visible); no Access Denied |
| Teacher, Staff, Counselor, Nurse, Student, Parent | Access Denied |

A user holding several roles at the school is allowed when ANY of them is a
finance-staff role (vitest: `packages/abac/src/engine.test.ts`, multi-role users).

