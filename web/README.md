# Folio Web

Folio Web runs in a browser on iPhone, iPad, Android, Windows, macOS, and Linux. Use **Open PDFs** to select one or several files. **Open study folder** opens a folder if the browser's file picker supports it. Imported PDFs are kept in this browser so you can return without picking them again. The host serves the app and sample slides. Your local PDFs and study data are processed on the device.

Use **Save backup** in the header to export selected decks, the active collection, or your full library. On another browser, import the downloaded `.folio` file through the same menu. Use **Import backup** on Home to open a .folio file from either web or desktop Folio. Desktop builds with backup support offer **Export .folio backup** in the deck sidebar. Folio flags new PDFs, annotations, and changes to decks or reading progress until they are backed up. The save icon opens **Download .folio**. Supported browsers also show a standard confirmation on leaving. Keep a backup before clearing site storage. Existing annotations with the same ID and existing collection progress are preserved on import.

From [PESUmate+](https://github.com/RealAdhi/pesumate-plus), choose **Open in Folio Web** to study a course unit as a collection of separate decks in a new Chrome tab. The extension transfers the collection directly inside Chrome. For offline sharing or desktop import, choose **Folio backup (.folio)** in PESUmate+ and open the downloaded file in Folio. Multi-unit exports from PESU-MAX and the original PESUmate open each included unit in its own Folio study tab.

Use **Open in desktop** in the header to launch an installed copy of Folio. When study tabs are open, the browser saves a single .folio file with their decks and study data. An updated desktop app imports it from Downloads and reopens the tabs. If your browser saves elsewhere, use **Import backup** in the app. The dialog links to GitHub Releases for installation or updates.

On iPhone or iPad, open Folio in Safari and use **Share → Add to Home Screen → Open as Web App**. Once offline setup finishes during the first visit, Folio and saved PDFs can open without a connection.

Open **Draw** to sketch on a slide. Pen marks, freehand highlights, and text highlights are saved. Use **Pixel eraser** to remove only the part you touch or **Object eraser** to remove a whole mark. Under **Settings → Reading**, choose whether new text highlights also appear in Notes.

Export PowerPoint slides to PDF before importing. Use native Folio for direct PowerPoint import or Nearby transfers with Android.

## Development

Use Node.js 24 from the repository root.

```sh
npm ci --prefix web --omit=optional
npm --prefix web run build
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist/web
```

Open `http://127.0.0.1:8000/`. For browser tests, install both Playwright engines and dependencies, then run the tests.

```sh
npm exec --prefix web -- playwright install --with-deps chromium webkit
npm --prefix web test
FOLIO_BROWSER=webkit npm --prefix web test
```

With GitHub Pages set to GitHub Actions, pushes that change the web build on `main` publish automatically after Chromium and WebKit pass. Run **Folio Web** manually on `main` to redeploy the current version. The web build is written to `dist/web/`. For other static hosts, serve that directory over HTTPS without rewriting JavaScript modules or their MIME types.

The [implementation plan](../docs/folio-web-plan.md) maps the desktop features to their browser equivalents and follow-up work.


## Website analytics

Folio Web supports Cloudflare Web Analytics on the public GitHub Pages build. Add `youngcaptainkeos.github.io` in the [Cloudflare Web Analytics dashboard](https://dash.cloudflare.com/?to=/:account/web-analytics), then set the public site token from its JavaScript snippet as the GitHub Actions repository variable `FOLIO_WEB_ANALYTICS_TOKEN`. Run the **Folio Web** workflow on `main` to publish the configuration. The token identifies the site and appears in the published HTML.

Local builds and browser tests omit analytics by default. Removing the variable and redeploying removes the beacon and its network permissions.
