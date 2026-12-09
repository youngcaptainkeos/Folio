# Folio Web analytics archive

The standalone Worker saves daily counts from Cloudflare Web Analytics to D1 at 06:17 UTC. The Folio site continues to use its existing beacon. The first run backfills complete UTC days from the later of the configured tracking start and the earliest complete day Cloudflare allows. Later runs catch up from the last archived day and refresh seven recent days. A successful query with no events for a day records zero. Each batch replaces counts by date so retries can resume without double-counting. An interruption longer than Cloudflare's retention window can leave a gap in coverage.

## Deploy once

Use the Cloudflare account that owns the Folio Web Analytics site. Use Node.js 24 and run commands from this directory.

1. Run `npx wrangler login` and `npx wrangler d1 create folio-analytics`.
2. Copy `wrangler.toml.example` to `wrangler.toml`. Fill in the D1 database ID, Cloudflare account ID, Folio Web Analytics site tag, and the date the live beacon first tracked visits. The configuration copy is ignored by Git. Choose a new database if switching the archive to another site.
3. Create a [Cloudflare Analytics API token](https://developers.cloudflare.com/analytics/graphql-api/getting-started/authentication/api-token-auth/) scoped to this account with **Account Analytics Read**. Supply this token to Wrangler's secret prompt. The public beacon token already used for the Folio Web build is a different credential.

   ```sh
   npx wrangler d1 migrations apply folio-analytics --remote
   npx wrangler secret put ANALYTICS_API_TOKEN
   npx wrangler deploy
   ```

4. After the first scheduled run, open the Worker URL printed by Wrangler and compare a full UTC day with the Cloudflare dashboard using the same site and date filters. Sampling can cause minor differences. Failed jobs appear in Workers logs. Until the first successful run, the page displays a waiting message.

## Find the total

Bookmark the Worker URL. It shows recorded visits, page views, the actual date range, missing days inside that range, and an overdue status when the most recent archived day is more than three days old. The Worker exposes aggregate counts only.

- `/total.json` returns the same aggregate values and the overdue flag for automation.
- `/badge.json` provides a Shields endpoint payload. Paste its full URL into [Shields Endpoint Badge](https://shields.io/badges/endpoint-badge) to get a README or portfolio badge. The badge shows the archived start date and labels overdue totals or totals with missing days as partial.
- To keep all counts private, set `workers_dev = false` before deploying. Open the D1 console and run `SELECT * FROM lifetime_analytics;` to see the total on demand.

Visit counts follow Cloudflare's visit metric. Traffic before the beacon started, traffic outside Cloudflare's recoverable window at setup, and visits for which the beacon never reported are outside the total.
