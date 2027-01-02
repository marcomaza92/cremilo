# Comparing a pull request with staging

Staging is the QA environment. `pnpm qa:compare` screenshots every entry of `screens.ts` on staging and on your
checkout, at 320, 820 and 1440px: parts of a screen, whole screens, and the screens that follow a feature (adding
an entry or a rate). One differing pixel fails the run.

```
supabase start
pnpm qa:compare                      # against origin/staging
QA_BASE_REF=<commit> pnpm qa:compare
pnpm qa:compare -g config            # only some screens
```

It builds both commits and runs them against the local database. Results are in `reports/qa/`, which git ignores:
`differences/` holds the staging, new and difference images of what failed, and `report/` the HTML report.

## A change that is meant to look different

Add an entry to `app/qa-changes.json` in the pull request that makes it, naming an approved mockup under
`designs/flows/`:

```json
[{ "screen": "config", "design": "CRE-71/rates.list", "ticket": "CRE-81" }]
```

That screen is then not compared with staging. Its images from both sides are attached to the report, for the
reviewer to hold against the mockup. Earlier entries stay in the file and count for nothing.

## Two deployed addresses

To compare a Vercel preview with the staging deployment, set `QA_STAGING_URL`, `QA_PREVIEW_URL`, `QA_EMAIL`,
`QA_PASSWORD` (an account made only for this) and, for a protected preview, `VERCEL_AUTOMATION_BYPASS_SECRET`.
Keep them out of the repository. Screens that save data are skipped, because the deployed database is production's.
A run against deployed addresses writes no HTML report, which would record the password.
