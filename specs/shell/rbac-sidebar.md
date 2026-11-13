# Shell — RBAC sidebar matrix

**Seed:** `e2e/tests/seed.spec.ts` (per-role via `test.use({ role })`)

The home sidebar is the platform's RBAC contract with the operator: which of
the four module entries (Academics, People, Finance, Settings) each persona
sees, and which home flavor (admin `home`, `home-student`, `home-parent`)
they land on. Expected visibility is COMPUTED from the real ABAC engine
(`packages/abac/src/engine.ts` `can()`) against the nav items' declared
permissions (sidebar-modules.ts), so the spec tracks the permission matrix
automatically instead of hardcoding a table.

### 1. Admin-home roles

For each of TenantAdmin, Principal, VicePrincipal, Teacher, Accountant,
Staff, Counselor, Nurse:

#### 1.x <Role> sees exactly the permitted module entries
**Steps:**
1. Navigate to `/home` as <Role>
2. For each of Academics (view students), People (view staff),
   Finance (view billing), Settings (view settings): assert the sidebar link
   is visible iff `can(user, permission)` allows it

Snapshot of today's matrix (informational — the spec computes it):

| Role          | Academics | People | Finance | Settings |
|---------------|-----------|--------|---------|----------|
| TenantAdmin   | ✓ | ✓ | ✓ | ✓ |
| Principal     | ✓ | ✓ | ✓ | ✓ |
| VicePrincipal | ✓ | ✓ | ✓ | ✓ |
| Teacher       | ✓ | ✓ | ✗ | ✓ |
| Accountant    | ✓ | ✓ | ✓ | ✓ |
| Staff         | ✓ | ✓ | ✗ | ✗ |
| Counselor     | ✓ | ✓ | ✗ | ✗ |
| Nurse         | ✓ | ✓ | ✗ | ✗ |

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

