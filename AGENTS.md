# Folio development

- Treat Linux, macOS, and Windows as supported targets for every user-visible change. The owner reviews the Linux build.
- Keep reader behavior in the shared UI and study backend. Keep desktop integrations in the platform shells and preserve feature parity.
- Check changes locally on Linux and run the repository's Linux, macOS, and Windows CI matrix when GitHub access is available. Report any platform whose behavior could not be verified.
- After each user prompt that changes the repository, verify the result and make a Git commit before replying. Stage only changes that belong to the task. For a prompt that leaves the repository unchanged, skip the empty commit.
- Push each verified commit to GitHub after creating it. Use the repository's default branch unless the user requests a different branch or a pull request. Preserve remote changes and verify the destination after pushing.

## Project layout and conventions

- `ui/` contains the shared HTML, CSS, and JavaScript reader. `study.py` handles desktop study data. Preserve existing library data and backup compatibility when changing either.
- `bootstrap.py`, `qt_desktop.py`, and `desktop.py` handle desktop startup and platform integration. `chromium.py` and `portable_pdf.py` support desktop rendering. Nearby transfer and sync live in `nearby.py` and `nearby_state.py`.
- `web/` contains the browser shell, local library, and service worker. `android/` contains the native Java PDF reader and Nearby client. `packaging/` and `.github/workflows/` contain packaging and CI configuration.
- Follow the surrounding Python, JavaScript, and Java style. Reuse existing reader and storage logic, preserve accessibility and platform parity, and keep unrelated changes out of the diff. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Build and test

Run commands from the repository root.

| Area | Commands and verification |
| --- | --- |
| Desktop | Install source dependencies per the [README](README.md#install). Run `python -m unittest discover -s tests -v` and `node --check ui/app.js` for desktop or shared UI changes. CI also runs compilation and the Qt launcher help check. |
| Linux packages | Follow the [Linux build prerequisites](README.md#build-linux-packages-locally). Run `FOLIO_BUILD_PYTHON=python bash packaging/build-appimage.sh VERSION` and `sh packaging/build-deb.sh VERSION` with the intended version. For rendering, conversion, or packaging changes, open a PDF and a PowerPoint deck on the platforms you can test. |
| Web | Use Node.js 24. Run `npm ci --prefix web --omit=optional`, `npm --prefix web run build`, `npm --prefix web test`, and `FOLIO_BROWSER=webkit npm --prefix web test` for web changes. See [Playwright setup](web/README.md#development). |
| Android | Use JDK 17, Gradle 8.7, and SDK Platform 34. Run `gradle -p android :app:assembleDebug`. Smoke-test the changed flow on a device or emulator when available. See [Android build instructions](android/README.md#build). |

For documentation-only changes, review the diff and verify the affected links and commands. Record checks run and any applicable checks you could not run.

## Two-agent collaboration

- Before starting each task, both agents must read `AGENTS.md`, `TASKS.md`, and `HANDOFF.md` in their own worktree. Check the latest integrated copies and the other agent's published task updates for claims that are still awaiting integration. Inspect `git status --short --branch` and `git worktree list`.
- Use one branch and worktree per agent for simultaneous code edits. Keep `main` for integration. The desktop agent uses `agent/desktop` in `../folio-desktop`, and the CLI agent uses `agent/cli` in `../folio-cli`. Open each account in its assigned worktree. Confirm the path and branch before editing.
- Claim the task in `TASKS.md` with your agent, branch, and expected files or components, then publish that update on your branch before editing application code. Check for overlapping ownership. If both agents need the same files, agree on order or file ownership before editing. Keep the other agent's worktree and branch untouched.
- Commit each meaningful implementation step separately. Stage only your task's files and inspect the staged diff. Push verified commits to your assigned branch during parallel work and integrate through a PR or an agreed handoff. Preserve both agents' task and handoff entries when resolving conflicts. Avoid force-pushing or rewriting another agent's commits.
- After finishing a task, update both `TASKS.md` and `HANDOFF.md` before the final response. Record the outcome, branch or commit, verification, decisions, and any remaining work. If blocked, keep the task open and record the blocker. Commit and publish the updates with the work so the other agent can read them.
