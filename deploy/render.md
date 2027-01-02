# Running T3adi on Render

[`render.yaml`](../render.yaml) describes the website, the API and the
database. The reasons are in
[ADR 0004](../docs/adr/0004-everything-on-render.md).

| Part     | On Render   | Cost each month         |
| -------- | ----------- | ----------------------- |
| Website  | `t3adi`     | Free                    |
| API      | `t3adi-api` | $7                      |
| Database | `t3adi-db`  | $6, plus $0.30 for 1 GB |

Storage grows by itself when it is nearly full, and so does its price.

## Set it up

1. Add a payment method to the Render workspace.
2. Create the Blueprint from this repository, on the branch to run: `main` for
   the live site.
3. Review the plan, and fill in the values it asks for:

   | Name                                     | Value                                                   |
   | ---------------------------------------- | ------------------------------------------------------- |
   | `ORS_API_KEY`                            | From <https://openrouteservice.org/>                    |
   | `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | Optional, see [Daily summary](README.md#daily-summary)  |
   | `VITE_MAPTILER_KEY`                      | The map key that is restricted to the website's address |
   | `VITE_CARTO_KEY`                         | Optional, for the backup map                            |

   `MODERATOR_TOKEN` is generated.

4. When both services are live, check that they answer:

   ```bash
   bash deploy/smoke.sh https://t3adi.onrender.com https://t3adi-api.onrender.com
   ```

5. Create the [downtime alert](README.md#downtime-alert) with the API's address.

## How a release works

Merging into `main` starts a release once the checks on GitHub pass. Render
builds the API, applies new migrations, and switches over only when the new API
is ready. If a step fails, the previous version stays.

Migrations are not undone. The previous version must keep working after a new
migration, so remove a column or a value one release after the code stops
using it. The website and the API are released separately, so each must also
work with the previous version of the other.

A change to `render.yaml` on that branch is applied too, including its prices.

## Use T3adi's own domain

1. In Render, add the domain to `t3adi` and a subdomain such as `api.` to
   `t3adi-api`, then create the DNS records it shows.
2. In `render.yaml`, replace the `fromService` of `CORS_ORIGIN` with a `value`:
   the website's address. Do the same for `VITE_API_BASE_URL` with the API's.
   Both start with `https://` and have no `/` at the end.
3. Restrict the map keys to the new domain.

## Restore the database

Open `t3adi-db` → Recovery in Render and choose a moment in the last 3 days.
It creates a new database and leaves the old one alone. Point `DATABASE_URL` in
`render.yaml` to the new one.

Before a risky change, create an export on the same page and download it.
Render deletes exports after 7 days.

## Restore a hidden report

Copy `MODERATOR_TOKEN` from `t3adi-api` → Environment. List the flagged and
hidden reports, then put the `reportId` in place of `REPORT_ID`:

```bash
read -rs MODERATOR_TOKEN
curl -s -H "Authorization: Bearer $MODERATOR_TOKEN" \
  https://t3adi-api.onrender.com/api/moderation/flags
curl -s -X POST -H "Authorization: Bearer $MODERATOR_TOKEN" \
  https://t3adi-api.onrender.com/api/moderation/reports/REPORT_ID/unhide
```
