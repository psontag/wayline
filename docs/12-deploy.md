# Deploy

Every push to `main` deploys the app to `https://wayline-api.<subdomain>.workers.dev`, behind Cloudflare Access. The `deploy` job in `.github/workflows/ci.yml` does it all. It can also be started by hand (Actions → CI → Run workflow).

## What the pipeline does

1. Lint, typecheck, test, format check. In parallel: the browser tests. If anything fails, nothing deploys.
2. Restores the route data of this pipeline version from the cache. If there is none, it starts the data workflow and skips the deploy.
3. Runs `apps/api/scripts/setup-cloudflare.ts`. It finds or creates, by name:
   - the D1 database `wayline`
   - the workers.dev subdomain, if the account has none
   - the one-time PIN login method (a code by email)
   - the Access app on the workers.dev address, with the emails from `ACCESS_EMAILS`, straight to the one-time PIN login, 30-day sessions
4. Applies D1 migrations.
5. Builds and deploys the Worker with the ids from step 3 (`cloudflare.config.ts`).
6. Checks that the app asks for a login. The deploy fails if it answers without one.

Running it again changes nothing unless something differs. Nothing is ever deleted.

Each deploy holds everything on `main`. If a newer push cancels a waiting run, the newer run deploys both.

## Route data

`.github/workflows/data.yml` builds the route data, which takes about 30 minutes. It runs next to the deploys and starts a deploy when it is done.

| When | What happens |
|---|---|
| App change | Deploys with the data that is there. |
| New month | The data is built in the background. Deploys go on with the older data. |
| Pipeline change | The live version stays until the new data is built. Merges in that time go live with it. A PR shows a warning before. |

- The app only ships with data of its own pipeline version, so it can always read it.
- `.github/actions/route-data/action.yml` has the files that count as a pipeline change.
- If a data build fails after a pipeline change, nothing deploys until it is fixed. Start it again under Actions → Route data → Run workflow.

### Compatibility

The app and the route data change at different times. An open browser tab can also be older than the data. So both must work with a newer or older counterpart.

| Change | Rule |
|---|---|
| New field or file | Optional in `packages/domain/src/geodata.ts`. Without it, the app hides what needs it. |
| Removed or renamed field | First the app stops reading it. The data drops it in a later PR. |
| New binary layout | A new magic or `format` number. The app reads the old one too. |
| New value in a list, e.g. a way type | The app treats unknown values as "other". |

An exception is fine when this takes a lot of effort. Say so in the PR.

## Caching

`apps/web/public/_headers` sets the cache headers for static files.

| Path | Cache |
|---|---|
| `/data/<version>/*` | One year, `immutable`. The version changes with every data build or pipeline change. |
| `/data/latest.json` | Default: checked on every visit. |
| `/data/mock/*` | Default. Committed and rebuilt in place. |

## One-time setup by the owner

These steps need a login, a card or a secret, so they can't be automated.

1. **Cloudflare account** with two-factor login.
2. **Zero Trust**: open Zero Trust in the dashboard, pick a team name and the Free plan. It asks for a card but charges nothing. Turn on billing email alerts under Billing.
3. **Deploy token**: My Profile → API Tokens → Create Custom Token, account level only, no zones:

   | Permission | Level |
   |---|---|
   | Workers Scripts | Edit |
   | D1 | Edit |
   | Account Settings | Read |
   | Access: Apps and Policies | Edit |
   | Access: Organizations, Identity Providers, and Groups | Edit |
   | Workers Tail | Read |

4. **GitHub** → Settings → Secrets and variables → Actions:
   - Secrets: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`
   - `ACCESS_EMAILS`, as a variable or a secret: comma separated, e.g. `me@example.com,friend@example.com`
5. **Debug token** for this machine, read only:

   | Permission | Level |
   |---|---|
   | Workers Tail | Read |
   | Workers Observability | Read |
   | D1 | Read |
   | Account Analytics | Read |
   | Account Settings | Read |

   Save it in `.cloudflare.env` in the repo root (git-ignored):

   ```
   CLOUDFLARE_API_TOKEN=...
   CLOUDFLARE_ACCOUNT_ID=...
   ```

Then run the workflow once.

## Routing

The app routes in the browser on the routing tiles of the dataset (`VITE_ROUTING=local`). No server is involved.

## Users

- Add or remove someone: change `ACCESS_EMAILS` and run the workflow.
- Login is a one-time PIN by email.
- Zero Trust Free allows up to 50 users.

## Free tier

Only products that stop at their free limit: Workers, static assets, D1, Access. Never enable the Workers Paid plan, R2, Containers, Images, Stream or Argo. The deploy token can't change billing.

## Debugging

With `.cloudflare.env`:

```sh
set -a; . ./.cloudflare.env; set +a
pnpm --filter @wayline/api exec wrangler tail wayline-api
```

Workers Logs are on (`observability` in `cloudflare.config.ts`) and searchable in the dashboard.
