# Deploying uat

A merge into `uat` does not deploy (`vercel.json`, `git.deploymentEnabled`). The free plan's daily deployment cap stopped uat on 24 Dec 2026.

The merge captain deploys on purpose, one deployment of uat's head commit, and only when:

- the E2E Full Suite is green on that exact commit,
- the last uat deployment is at least one hour old,
- at least five slots of the day's cap stay free for production. Canceled deployments are counted as used.

Create it with the Vercel API or connector (project `edforge-saas-frontend`, git ref `uat`, the commit's sha), then check that uat.edforge.app points at the new deployment. A refused deployment is not retried in a loop.
