# Families and guardians: why the app shows two lists, and the backend spike it needs

The CEO's comments on round 3 (S3 Families, S4 Guardians):

- "Families" and "Guardians" read as the same thing.
- Siblings and finance agreements also hang off the family and guardian.
- The backend needs a thorough audit and a spike before the screens settle.

This note records what the code does today (backend `origin/main` @ `36fc2b7c`) and the questions the spike has to answer. The spike is filed as **shoaibrain/edforge#1602**; the draft text is kept at the end for reference.

## What the backend has today

There are three overlapping ideas of "family", plus two finance features that read them.

| Concept | Where | What it is |
| --- | --- | --- |
| **Family group** | `academics/src/common/entities/family.entity.ts`, `families/*` (behind the `familyGroups` flag) | An explicit group of **students only**, within one school. A member row per student, plus a GSI for "family of student X". Guardians are not members. |
| **Guardian** | embedded on each student row; `students/guardian-directory.ts` | Each student carries its own guardian copies. The "Guardians" list is a directory that merges copies of the same person by a shared contact link, else email, else phone (`guardianKey`). |
| **Shared contact** | `students/shared-contacts.ts` (behind the `acadSharedContacts` flag, default off, waiting on Platform Core #926) | Links guardian rows across siblings as **one person** (an Ed-Fi Contact), so an edit writes every linked row. |
| **Sibling suggestion** | `families/sibling-dismissals.ts` | Students who share a guardian are suggested as siblings, and a "not a family" dismissal is recorded. |
| **Portal link** | `common/entities/guardian-link.entity.ts` | A guardian's parent-app account (`userId`) linked to a student. |
| **Billing agreement** | `finance/src/common/entities/billing-agreement.entity.ts` | Per student, with at most one active agreement each. Families are read over HTTP from academics. |
| **Family billing, sibling discount** | `finance/src/family-billing/*`, `discount-rules/sibling-count.resolver.ts` | "Pay for the family" and "how many active siblings" both resolve the academics family group. If it's missing, the discount is 0 and never throws. |

## Why the screens confuse

1. **Two lists of the same people.** Families lists households of children. Guardians lists the adults, merged on the fly. To a school, a family *is* its children and its guardians together.
2. **Three sources of truth for "siblings":** the family group, a shared guardian, and the agreement's members. They can disagree; nothing reconciles them.
3. **A guardian isn't one record.** The same parent is a copy on each child until shared contacts are switched on. An edit can update one child's copy and miss the others.
4. **Who pays isn't modelled.** The payer of a family's fees is implied by agreements and receipts, not stated on the family.

## Design decision for round 3 (already on the canvas)

- **One concept: Family.** A family holds its **children** and its **guardians**. Students › Records lists Families only; there is no top-level Guardians list.
- **Guardian** is a role inside a family (Father, Mother, Grandfather), with contact actions and "pays the fees".
- The family screen (S4) shows children, guardians, the fee agreement and the balance, with Take payment.
- Signals that lived on the Guardians list become **filters on Families**: can't be reached, no guardian, may be the same family.

The screens assume the model below. Until the spike lands they render from today's data: guardians de-duplicated by `guardianKey`, siblings from the family group.

## Questions for the spike

1. **The Contact as the person:** switch on shared contacts (#926) as the single guardian record (Ed-Fi Contact plus StudentContactAssociation), with a migration that merges existing copies.
2. **The family as a household:** do family groups gain guardian members (contacts), or is a family derived from shared contacts? Choose one source of truth for siblings, and make the sibling discount and family billing read only that.
3. **The payer:** store the paying guardian on the family, or on the agreement. Receipts and agreements reference the payer.
4. **Across schools:** can a family span two schools of one organization (siblings in different branches)? Today the family group is scoped to one school.
5. **Migration and rollback:** a dry run on internal-dev, counts of merges and conflicts, and no change to invoices already issued.
6. **Read cost on phones:** one read for a family with members, guardians, agreement and balance, within the P6 budget.

## Draft issue (for `shoaibrain/edforge`)

**Title:** Spike: one family model (children + guardians + payer) across academics and finance

**Body:**

> The phone redesign (#717 round 3, frontend PR #726) shows one concept, a Family that holds its children and guardians, instead of separate Families and Guardians lists. The backend has three overlapping family notions and two finance readers:
>
> - the family group, which holds students only;
> - guardians embedded per student, merged by `guardianKey`;
> - shared contacts, behind `acadSharedContacts`, which waits on #926;
> - sibling suggestions;
> - billing agreements, family billing and the sibling discount, which read the family group.
>
> Spike questions:
>
> 1. Make the Contact the single guardian record, with a migration plan.
> 2. Pick one source of truth for siblings, and make finance read only it.
> 3. Model the payer.
> 4. Decide whether a family can span schools in one organization.
> 5. A migration dry run on internal-dev.
> 6. One read for the family screen.
>
> Output: an ADR plus a sized plan. No production change in the spike.
>
> Evidence: `docs/design/hig-audit/family-guardian-spike.md` in the frontend repo.
