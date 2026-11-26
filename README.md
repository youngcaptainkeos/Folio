# Folio

Folio is a local Linux desktop reader for studying PDFs and PowerPoint slide decks in order.

## Launch on Zorin OS or Ubuntu

From this folder, run `./Folio`, or run `./Folio --install` to add Folio to your applications menu. You can also pass a folder or document directly, for example `./Folio "/path/to/Slides"`.

Folio opens in a standalone window using an installed Chrome, Brave, or Chromium. The window uses its own temporary browser profile and connects to Folio on this computer. The file picker uses Zenity, PDF rendering uses Poppler, and PowerPoint conversion uses LibreOffice Impress. Folio can work offline. If a Chromium browser is unavailable, Folio falls back to GTK and WebKitGTK. Set `FOLIO_BROWSER=brave-browser` before launching to pick a specific Chromium browser.

## Study a folder

- **Open study folder** loads the PDFs and PowerPoint decks in the selected folder. It sorts numeric components naturally, so 2.9 comes before 2.10. Scroll directly into the next deck or select it in the collapsible index. When you reopen a folder, choose **Continue** or **Reset progress**.
- **Open a document** opens a standalone PDF or PowerPoint, including an already-merged PDF. Use the top-right window icon to open the current deck and page in a separate window. Reading in a folder's pop-out updates the folder's progress.
- Use **+** in the top bar to open another folder or document in its own tab. Switch tabs without losing your page or zoom, and use **×** to close a tab.
- Click a word or drag over several words and choose **Highlight** or **Add note**. Click an existing highlight to reopen its note. The margin panel can move to either side. **Page note** can reference any page, including an image-only scan. Text selection requires a selectable PDF text layer.
- Use **↑ / ↓** or **← / →** to move one page at a time across decks, regardless of page size. Advancing by scrolling or pressing **↓ / →** marks the rendered page you leave as read. A page also counts as read after eight focused seconds in one visit. The check button marks or unmarks it manually.
- Under **Settings**, choose **Cumulative** to count through the furthest page reached across decks or **Pages read only** to count recorded reads. The progress pill opens your study timers and estimated time to completion.
- The upper-left page field shows your position out of all pages in the open folder or document. Enter a page number there to jump across decks.
- Use the bookmark icon in the page toolbar to give a page a title. Open **Bookmarks** in the sidebar to jump to a saved page. Use the same toolbar button to edit or remove its bookmark.
- Use the eye icon or **H** to hide the controls and keep scrolling through slides. Press **Esc** or **H** to show them again. The full-screen button or **F** switches full screen independently.
- Collapse the header from the top bar and restore it with the expand button next to the page controls. In slide-only view, the corner **×** returns to the reader controls.
- On X11 and XWayland, Folio puts minimize, maximize, and close in its own header when `wmctrl` and `xprop` are available. Drag an empty area of the header to move the window.
- Use **− / +** in the toolbar to zoom out or in. Select **Fit** or the zoom percentage to fit the page to the available width again.
- The estimate uses the average focused time on measured completed pages and adjusts for the share of the current session spent reading. The per-page timer pauses when you switch away from Folio. The elapsed session clock keeps running.
- The theme button switches the app between light and dark. The half-filled circle beside the zoom controls switches the slide content independently. Dark content applies a display filter that can change the appearance of diagrams and photos.

Folio autosaves notes, highlights, reading time, completion, and your last location on this computer. It saves them in `${XDG_DATA_HOME:-~/.local/share}/folio-reader/study.sqlite`. To take notes out of Folio, **Export notes** writes a Markdown file with the quoted text and page references. To back up all study state, close Folio and copy the SQLite file. Original PDFs and presentations stay intact.
