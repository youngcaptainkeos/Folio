# Folio Web implementation plan

Folio Web is a free static app for modern Safari on iPhone and iPad and modern browsers on Android, Linux, macOS, and Windows. Users pick local files. Rendering and study data stay in the browser. GitHub Pages hosts the app files. There is no Folio account or application server.

## Architecture

- Keep the desktop reader and browser reader on the same HTML, styles, themes, demo slides, and study interaction code in `ui/`. The build adds the web shell and loads its local RPC adapter ahead of the shared reader. Desktop shells continue to use the existing Python service.
- Render PDFs locally in a self-hosted PDF.js worker. Preserve page geometry and selectable text for search, highlights, clipboard actions, accessibility, and diagram capture. Limit live PDF documents and use the shared reader’s page virtualization. Use file content hashes for browser document identity.
- Store PDF copies separately from the study catalog in IndexedDB. Use transactions for progress, notes, bookmarks, preferences, deck order, and library imports. Collection-scoped progress and timing remain separate from document annotations. Merge clock intervals and use reset epochs so a delayed write cannot undo a reset.
- Cache versioned app assets with a service worker and keep documents in IndexedDB. A new service worker waits for the user to apply the update after saving the session. Delete only old Folio caches. A site-data reset can remove stored PDFs and study data, so support a portable backup.
- Build from the pinned npm lockfile. Serve the same generated output locally and on GitHub Pages. Run the desktop matrix and browser tests in Chromium and WebKit before a deployment.

## Desktop feature coverage

| Desktop workflow | Web implementation and acceptance criteria |
| --- | --- |
| Home, guided tour, samples, recent collections | Reuse Home and the guided tour. Open the bundled multi-deck demo, return Home from the logo, and resume a saved collection. |
| PDFs, folder picker, multiple documents, drag and drop | Pick files explicitly, including multiple PDFs through iOS Files, or drop PDFs on desktop. Folder import uses the browser picker. Save a local copy for later sessions. A first-run smoke test must open PDFs without uploading their contents. |
| PowerPoint and LibreOffice | Export PPT or PPTX to PDF and open the result. Direct conversion remains a separate project. A client-side converter must be tested for large presentations, embedded fonts, diagrams, and slide layout before exposing direct import. Keep this workflow offline. |
| Collection tabs, reorder, restore, rename, open deck separately | Reuse tab controls, keyboard shortcuts, and the saved tab session. Open a deck in a separate browser tab with its page and collection scope. |
| Deck index, reorder, add, remove, restore | Reuse the deck sidebar, context actions and insertion choices. Add files explicitly to an existing collection. Persistent filesystem watching requires a browser that grants a directory handle and is a follow-up. A web collection keeps its imported copy if the original changes. |
| Continuous reading, page arrows, zoom, spread view, page colours, Rewind me | Use the shared page viewport, page jump, history, native Safari gesture events, and touch pinch support. Provide slide-only reading on browsers without document fullscreen. Adapt controls and side panels for phone widths. |
| Search, copy text, highlights, notes, diagrams | Use extracted PDF text and coordinates. Support page notes for scans. Reuse the notes index, compiled notes tab, diagram viewer and Markdown export. Verify rotated and scanned pages, and improve matching for complex scripts and layouts when testing finds errors. |
| Bookmarks and progress | Reuse bookmarks with labels and descriptions, spreads, mark-read controls, cumulative and explicit read counts, and per-deck, progress-only, and full-collection reset flows. Preserve annotations across progress resets. |
| Study clock, AFK, ETA, focus timer, completion | Reuse study clocks, intervals, pause, read counts, estimate, Pomodoro controls, and celebration preferences. Browser background policies can suspend UI updates. Verify elapsed time after resuming and the independence of reset types. |
| Themes, dyslexia mode, keyboard and visibility | Reuse palettes, paper colours, OpenDyslexic, reading-text view, adjustable hotkeys, reduced motion, slide-only mode, and the responsive deck/sidebar controls. Native Spotify shortcuts have no browser equivalent. Verify with keyboard and screen readers. |
| Spotify desktop player | Open Spotify's own web player or play a local audio file in Folio while reading. Native playback status, seek, and control would require an opt-in integration with a supported Spotify authorization flow. Keep local audio functional without it. |
| Nearby QR, progress, and firewall setup | Export selected decks, a collection, or the entire library as a `.folio` file for another browser, preserving PDF bytes, annotations, progress, and positions. Verify hashes before importing. Existing browser edits win on conflicts. The desktop and Android Nearby protocol remains available in their own apps. Browser QR pairing is a follow-up requiring a browser-compatible authenticated transport, an iPhone network permission test, and round-trip interoperability tests. |
| Updates, native windows and installers | The service worker updates app assets. Web users can add Folio to the iPhone or iPad Home Screen. Browser tabs stand in for native child windows. Desktop installers and native window controls remain part of desktop Folio. |
| Privacy, help, support and exports | Reuse settings, terms, coffee link, and support entry points. Describe local browser persistence and host requests. Test clearing storage and restoring a previously exported bundle. |
| Desktop migration | Use **Export for Folio Web** in the desktop deck sidebar to write a browser-compatible collection. Resolve original or converted PDFs, map local IDs by PDF content, and include annotations, positions, progress, and study time. This action is available in desktop builds from the updated source. Import through **Transfer and backup** in the browser. |

## Verification and deployment

1. Run the Python desktop regression suite and build the web app from a clean checkout.
2. Run the browser smoke test on Chromium and WebKit. It must open local files, render text, save bookmarks, notes and read progress, transfer a verified backup into another browser profile, and reopen the app offline under a GitHub Pages-style path.
3. On a physical iPhone and iPad, open a PDF from Files, add Folio to Home Screen, check narrow layout and pinch, import a backup, and restart offline. Also exercise a large scan, a rotated PDF, and a PDF with CJK fonts. Simulator and engine tests complement this device check.
4. Deploy GitHub Pages from the tested build using the manually triggered **Folio Web** workflow. Keep native releases independently versioned. A failed web build never replaces the working deployment.

See [build and use instructions](../web/README.md).
