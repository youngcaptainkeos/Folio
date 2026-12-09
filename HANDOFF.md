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
