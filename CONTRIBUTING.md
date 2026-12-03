# Contributing to Folio

Folio welcomes bug fixes, accessibility improvements, and suggestions for the study workflow. Open an issue for a larger change so we can agree on the behavior before you build it. For a small fix, a pull request is fine.

## Work on a change

1. Fork the repository and create a branch from `main`.
2. Follow the [source setup instructions](README.md#install). Use the Linux source option or the Windows and macOS source instructions for your platform.
3. Keep the change focused. Shared reader behavior belongs in the UI and study backend. Keep platform-specific integrations in the desktop launchers.
4. Run the [development checks](README.md#development-checks). If you change rendering, conversion, or packaging, open a PDF and a PowerPoint deck on each platform you can test.
5. Open a pull request and describe the user-visible change, the checks you ran, and any platforms you could not test.

Use sample documents you can share. Review screenshots and logs for private paths, notes, and credentials before posting. For vulnerabilities, follow the [security policy](SECURITY.md).
