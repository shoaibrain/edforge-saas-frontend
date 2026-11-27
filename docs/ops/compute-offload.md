# Compute-Cost Offload Guide (DR-035)

Keep GitHub Actions strictly inside GitHub Pro's free private-repo minute quota (`$0` overage) by splitting workloads across three compute pools:

| Pool | What runs here | Typical time | Cost |
|---|---|---:|---|
| **GitHub Actions** | Fast guards (`gitleaks`, `zod` pin, `lint:routes`), affected PR `typecheck`/`lint`/`vitest --changed`, OIDC prod deploys | 2–5 min | `$0` (inside 3,000 free Pro min/mo) |
| **Google Cloud Build** (`cloudbuild.yaml`) | Full 4,600+ Vitest suite, full 30-package typecheck/lint, nightly Playwright E2E, backend DynamoDB Local + Lambda bundle checks | 4–8 min (`E2_HIGHCPU_8`) | Google Developer Program credits |
| **Google Colab** (`scripts/ci/edforge-colab-qa.ipynb`) | On-demand heavy regression runs, Playwright screenshot captures, and ad-hoc verification when off-laptop | 5–10 min | Free Colab / GCP credits |

---

## 1. Connect Google Cloud Build (One-Time, ~3 min)

1. Open **Google Cloud Console → Cloud Build → Repositories (2nd gen)** and connect the `shoaibrain` GitHub installation (`edforge-saas-frontend` and `edforge`).
2. Create two triggers on `shoaibrain/edforge-saas-frontend` pointing to `cloudbuild.yaml`:
   - **Trigger 1 (`fe-full-main`):** Push to `^main$`, substitution `_RUN_E2E=false` (runs full 30-pkg typecheck, lint, and 4,600+ Vitest on 8 vCPUs in ~4 min).
   - **Trigger 2 (`fe-nightly-e2e`):** Cloud Scheduler / manual trigger on `main`, substitution `_RUN_E2E=true` (runs full Vitest + Playwright E2E).
3. Create one trigger on `shoaibrain/edforge` pointing to `cloudbuild.yaml` (Push to `^main$` or nightly: Lambda bundles + full NestJS/CDK/scripts suites).
4. Optional CLI run anytime:
   ```bash
   gcloud builds submit --config cloudbuild.yaml --substitutions=_RUN_E2E=false .
   ```

---

## 2. Run Heavy QA Suites in Google Colab (Zero Local Compute)

1. Upload or open `scripts/ci/edforge-colab-qa.ipynb` in [Google Colab](https://colab.research.google.com/).
2. Add one Colab Secret (**key icon in left sidebar → Add new secret**):
   - Name: `GH_TOKEN` (fine-grained read-only PAT scoped to `shoaibrain/edforge-saas-frontend` and `shoaibrain/edforge` `Contents: Read`). Never hardcode tokens in notebook cells (`DR-021`).
3. Set `REPO`, `BRANCH`, and `MODE` (`fe-full-vitest`, `fe-targeted-vitest`, `fe-playwright-smoke`, or `be-full-unit-cdk`) in Cell 1, then click **Runtime → Run all**.
