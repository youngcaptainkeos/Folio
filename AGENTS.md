# Folio development

- Treat Linux, macOS, and Windows as supported targets for every user-visible change. The owner reviews the Linux build.
- Keep reader behavior in the shared UI and study backend. Keep desktop integrations in the platform shells and preserve feature parity.
- Check changes locally on Linux and run the repository's Linux, macOS, and Windows CI matrix when GitHub access is available. Report any platform whose behavior could not be verified.
- After each user prompt that changes the repository, verify the result and make a Git commit before replying. Stage only changes that belong to the task. For a prompt that leaves the repository unchanged, skip the empty commit.
- Push each verified commit to GitHub after creating it. Use the repository's default branch unless the user requests a different branch or a pull request. Preserve remote changes and verify the destination after pushing.
