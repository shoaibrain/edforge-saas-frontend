# V1 UI/UX close-out — integration branch

`feat/780-v1-ui-closeout` carries the whole V1 UI/UX close-out (wave 5) planned
in #780: fifteen sprints (S0–S14) stacked as one commit per ticket on one
branch, with one draft PR to `main`. The PR's Vercel preview always shows
the work done so far.

## Where the plan lives

| | Issue |
| --- | --- |
| Epic: how the work runs, decisions, backend gaps | #783 |
| Plan and audit | #780 |
| Design prototypes P-1…P-8 (round 4, `ec655a21` on `docs/780-design-prototypes`) | #781 |
| Production baseline | #782 |
| Backend fills (standing checklist, outside the chain) | #799 |

Sprints, each with its tickets as sub-issues in commit order:

| Sprint | Issue | Design gate |
| --- | --- | --- |
| S0 — rails: branch, request budget, route inventory | #784 | — |
| S1 — V1 close-out: A1, A2, H5, H2, real PWA | #785 | — |
| S2 | #786 | — |
| S3 | #787 | — |
| S4 | #788 | — |
| S5 | #789 | P-8 |
| S6 | #790 | P-2, P-3 |
| S7 | #791 | P-4 |
| S8 | #792 | P-2 |
| S9 | #793 | P-1 |
| S10 | #794 | P-3 |
| S11 | #795 | P-5 |
| S12 | #796 | P-6 |
| S13 | #797 | — |
| S14 — V1 stable: a11y, Nepali, dark mode, baselines, final crawl | #798 | — |

A gated sprint starts only after the owner writes its approval on #781
("P-8 approved", …). Silence is not approval.

## Commit convention

One commit per ticket (or a few, each green), in sprint order:

```
type(scope): summary (S3-07, #851)
```

`git log --grep 'S3-07'` finds a ticket's work. The ticket issue gets a
comment with the SHA and the evidence (tests, numbers, screenshots at 375 /
820 / 1280 in light and dark for UI changes).

## Branch rules

- Never force-push, and never rebase a published commit. Fix forward.
- `origin/main` is merged in only at sprint boundaries.
- Each sprint end is tagged `v1-closeout-sN`, so the owner can review
  sprint by sprint.
- Cloud Build `fe-pr-full-suite` and the Vercel preview must be green on a
  sprint's last commit before the next sprint starts.
- Only the owner merges. If asked, the branch can be merged at
  `v1-closeout-s5`, with the work continuing on a new draft PR.

## Release

- [`ROLLOUT.md`](ROLLOUT.md): the merge and deploy, the production smoke
  after the merge, the rollback (revert + `SW_KILL=1`) and the 48-hour watch.
- [`OPERATOR-NOTES.md`](OPERATOR-NOTES.md): what changed, for school operators,
  in English and Nepali.

## Resume ledger

[`PROGRESS.md`](PROGRESS.md) has one line per ticket (id, issue, SHA,
status). It is the record to resume from if GitHub writes fail.
