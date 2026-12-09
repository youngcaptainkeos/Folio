# Folio handoff

## Project state

- The pre-setup baseline was `f9f9367` on `main`, which added optional Cloudflare Web Analytics to Folio Web deployments. Recent commits also added desktop import of Folio backups, phone browser layout changes, and shared viewport panning for Android decks.
- The collaboration setup is documentation-only. See [AGENTS.md](AGENTS.md) for build commands and worktree rules and [TASKS.md](TASKS.md) for ownership.

## Implementation decisions

- The desktop reader shares its UI and study backend across Linux, macOS, and Windows. Keep platform integrations in their respective shells.
- Folio Web stores library data locally and uses `.folio` backups for portability. The web build includes analytics only when configured for publication. See the [web README](web/README.md).
- Desktop and Android Nearby sync uses the last shared state after the first sync. Desktop changes win when both devices edit the same item differently. See the [Android README](android/README.md#nearby).

## Known bugs and limitations

- No application bugs were verified during this documentation setup.
- The browser reader accepts PDFs. Convert PowerPoint files to PDF first or open them in native Folio.
- Guest Wi-Fi isolation, a firewall, or a busy transfer port can block Nearby. Follow the [Nearby troubleshooting guide](docs/nearby-troubleshooting.md) when reproducing connection failures.

## Task handoffs

Add an entry after each task with the date, task, agent, branch or commit, decisions, verification, and unresolved issues. Keep earlier entries that still provide context.

- **2026-12-09 · Coordination setup · Codex CLI · `main`**. Reviewed the repository guidance and build commands. The setup changed documentation only. See [AGENTS.md](AGENTS.md#two-agent-collaboration) for the account-to-worktree mapping.
- **2026-12-09 · Analytics archive · Codex CLI · `agent/cli`**. The standalone Worker in `analytics/` archives daily Cloudflare aggregates in D1 and exposes the running total and a badge payload. Verified backfill, retry, totals, and missing-day behavior with mocked Cloudflare data and SQLite. The local D1 migration and Wrangler dry run passed. See the deployment entry below for live verification status. See [deployment instructions](analytics/README.md).
- **2026-12-09 · Analytics deployment · `agent/cli`**. The D1 migration is applied and the aggregate view returns an empty archive. The Worker is deployed at [Folio Web analytics](https://folio-analytics.folio-reader-stats.workers.dev/) with a daily 06:17 UTC trigger. Verified that the public totals endpoint responds and the remote D1 archive is empty before the first scheduled run. The first import is due December 10 at 06:17 UTC. After it runs, compare the first archived day with Cloudflare. The [deployment guide](analytics/README.md#live-deployment) lists the totals page, JSON endpoint, and badge link.
