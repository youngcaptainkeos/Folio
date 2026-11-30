# Folio

Folio is a desktop reader for studying PDFs and PowerPoint decks on Linux, macOS, and Windows. Open a folder to read its decks in order, or open individual documents in separate tabs. Your reading progress, bookmarks, and notes are saved on your computer.

**Install** · [Windows](#windows) · [macOS](#macos) · [Linux](#linux) · [Updating](#updating) · [Uninstall](#uninstall)

**Features** · [Reading and navigation](#reading-and-navigation) · [Notes and diagrams](#notes-and-diagrams) · [Progress and timers](#progress-and-timers) · [Spotify](#spotify) · [Appearance and controls](#appearance-and-controls)

[Data and troubleshooting](#data-and-troubleshooting) · [Development checks](#development-checks)

---

## Install

Download Folio from [GitHub Releases](https://github.com/youngcaptainkeos/Folio/releases). Choose the file for your operating system.

### Windows

1. Download the Windows `Setup.exe` and double-click it.
2. Follow the prompts, then open **Start → Folio**.

Python and the PowerPoint converter are included in version 1.3.45 and later. Windows may show a publisher warning because Setup is unsigned.

---

### macOS

1. In **Apple menu → About This Mac**, check your chip. Download the `arm64.dmg` for Apple silicon or the `x86_64.dmg` for Intel.
2. Open the DMG and drag **Folio** into **Applications**. Open Folio from there or from Spotlight.

Python and the PowerPoint converter are included in version 1.3.45 and later. If macOS blocks the first launch, confirm the download came from Folio’s GitHub release and see [Apple’s guidance](https://support.apple.com/102445). The app is not Apple-notarized.

---

### Linux

#### Step 1 — Choose one installation method

Choose Way 1, Way 2, or Way 3 and follow only those instructions. If your system supports Debian packages, Way 1 is the simplest install.

<details>
<summary>Way 1 — Debian package (best method for Debian-based systems)</summary>

On Debian-based distributions, download the `.deb` from [GitHub Releases](https://github.com/youngcaptainkeos/Folio/releases).

Open the downloaded `.deb` in your software installer. You can also open a terminal **in the folder containing the file** and run:

```sh
sudo apt install ./folio-reader_VERSION_all.deb
```

Replace `VERSION` with the version in the filename. Installing the package adds **Folio** and its icon to your applications menu. `apt` also installs Impress for PowerPoint support.

</details>

<a id="appimage"></a>
<details>
<summary>Way 2 — AppImage</summary>

1. Download the Linux x86-64 AppImage from [GitHub Releases](https://github.com/youngcaptainkeos/Folio/releases). If you downloaded a ZIP, extract it first.
2. In your file manager, go to the folder **where you can see the `.AppImage` file**, then choose **Open in Terminal**.
3. With one Folio AppImage in that folder, run:

   ```sh
   chmod +x ./Folio_*_Linux_x86_64.AppImage
   ./Folio_*_Linux_x86_64.AppImage --install
   ```

The install command copies the AppImage to `~/.local/share/folio-appimage/Folio.AppImage` (or under `$XDG_DATA_HOME` if set) and registers the Folio icon. Once **Folio** launches from your applications menu, you can delete the downloaded AppImage and ZIP. If you run Folio portably, keep the file you launch. Run the same two commands from the new download’s folder when updating.

For an **older test build without `--install`**, save [install-appimage.sh](https://raw.githubusercontent.com/youngcaptainkeos/Folio/main/packaging/install-appimage.sh) beside the AppImage. Open a terminal in that folder and run:

```sh
sh ./install-appimage.sh ./Folio_*_Linux_x86_64.AppImage
```

For **portable use**, make the AppImage executable and double-click it. Portable launch skips the applications-menu entry. If your system reports missing FUSE support, add `--appimage-extract-and-run` before `--install`, or use that flag on its own to launch.

</details>

<details>
<summary>Way 3 — GitHub source (advanced)</summary>

On Debian-based distributions, install the dependencies and register the launcher:

```sh
sudo apt update
sudo apt install git python3 python3-gi gir1.2-gtk-3.0 gir1.2-webkit2-4.1 poppler-utils zenity wmctrl x11-utils libreoffice-impress
git clone https://github.com/youngcaptainkeos/Folio.git
cd Folio
./Folio --install
```

The Debian and source launchers use Chrome, Brave, or Chromium when available and fall back to GTK and WebKitGTK.

</details>

#### Step 2 — Find Folio in your applications menu

After installing with any option above, open your applications menu and search for **Folio**. The installer or launcher command puts the app in the right location and registers its icon.

##### If Folio does not appear in your applications menu

If **Folio** is missing or has a generic icon after installation, sign out and back in. Unpin an old shortcut and pin the newly installed entry. If you switched from a per-user source or AppImage install to the Debian package, an old shortcut can take priority. Move it aside and sign out and back in:

```sh
launcher="${XDG_DATA_HOME:-$HOME/.local/share}/applications/io.folioreader.Folio.desktop"
if [ -f "$launcher" ]; then
  mv -i -- "$launcher" "$HOME/Folio-old-launcher.desktop"
fi
```

---

### Updating

| Install method | How to update |
| --- | --- |
| Windows | Quit Folio and run the newer Setup executable. |
| macOS | Quit Folio and replace it in **Applications** with the app from the newer DMG. |
| Linux AppImage | Run the newer AppImage with `--install`, or replace the old file if you run it portably. |
| Linux Debian package | Install the newer `.deb` through your software installer or `apt`. |
| Linux source | Pull the latest changes and run `./Folio --install` again. |

Your notes, bookmarks, and progress are kept in the [study data folder](#data-and-troubleshooting).

<details>
<summary>Advanced setup and bundled software</summary>

#### Run from source on Windows or macOS

Install Python 3.12, then run `Folio.cmd` on Windows or `python3 bootstrap.py` on macOS from the source folder. The first run downloads desktop dependencies. Install LibreOffice separately if you need PowerPoint support when running from source.

#### Bundled PowerPoint converter

Windows, macOS, and Linux AppImage builds bundle LibreOffice 26.8.3 for offline PowerPoint conversion and retain its license notices. [LibreOffice licenses](https://www.libreoffice.org/about-us/licenses/) · [Source archives](https://download.documentfoundation.org/libreoffice/src/26.8.3/)

</details>

---

## Uninstall

Quit Folio before uninstalling. These steps remove the app and keep your notes, bookmarks, and progress in the [study data folder](#data-and-troubleshooting).

| Platform | Remove Folio |
| --- | --- |
| Windows | Open **Settings → Apps → Installed apps**, find **Folio**, and choose **Uninstall**. On Windows 10, use **Apps & features**. This runs the uninstaller included with Folio Setup. |
| macOS | In **Finder → Applications**, move **Folio** to the Trash. |
| Linux .deb | Run `sudo apt remove folio-reader`. |
| Linux AppImage | For an integrated AppImage, remove `folio-appimage` and `applications/io.folioreader.Folio.desktop` under `${XDG_DATA_HOME:-~/.local/share}`. For portable use, delete the downloaded AppImage. |
| Linux source install | Delete `folio-desktop` and `applications/io.folioreader.Folio.desktop` from `${XDG_DATA_HOME:-~/.local/share}`. |

If you ran Folio directly from an extracted source folder on Windows or macOS, remove that folder and any shortcut you created. To also remove your study history, back up anything you want to keep, then remove the [study data folder](#data-and-troubleshooting).

---

## Features

### Reading and navigation

- **Open study folder** loads the PDFs and PowerPoint decks in the selected folder. It sorts numeric components naturally, so 2.9 comes before 2.10. Scroll directly into the next deck or select it in the collapsible index. When you reopen a folder, choose **Continue** or **Reset progress**.
- **Open a document** opens a standalone PDF or PowerPoint, including an already-merged PDF. Use the pop-out button beside the page counter to open the current deck and page in a separate window. Reading in a folder's pop-out updates the folder's progress.
- Use **+** in the top bar to open Home, where you can choose a folder, a document, or a recent item. Switch tabs without losing your page or zoom. Use the pencil to save a display name such as **DBMS Unit 4**, or **×** to close the tab.
- Use **↑ / ↓** or **← / →** to move one page at a time across decks, regardless of page size. Advancing by scrolling or pressing **↓ / →** marks the rendered page you leave as read. A page also counts as read after eight focused seconds in one visit. The check button marks or unmarks it manually.
- The upper-left page field shows your position out of all pages in the open folder or document. Enter a page number there to jump across decks.
- The rewind arrow sits beside the page counter. It becomes a clickable **Rewind me** button when you have an earlier reading position to return to, such as after jumping to a bookmark, deck, slide number, or search result. It restores the prior slide, scroll position, and zoom. Each tab keeps its own history while it is open. Stepping through matches for the same search keeps a single return point.
- Press **B** or use the bookmark icon to save or edit the active page’s bookmark with an optional title and description. Jump to it or delete it from **Bookmarks** in the sidebar. Change the shortcut under **Settings → Hotkeys**.
- Choose **Settings → Page layout → Two pages side by side** to read in spreads. Each deck starts a new spread. An odd last page sits alone. Click either page or use the arrow keys to select it. Bookmarks, page notes, and focused reading time follow the selected page. When both pages are unbookmarked, the bookmark dialog can save both as separate entries.
- Use **Ctrl+F** or **⌘F** to search selectable text across the current PDF or folder, including converted PowerPoint decks. Use **Enter** and **Shift+Enter** to move between matches, or **Esc** to close search. Image-only slides require a text layer to be searchable.

---

### Notes and diagrams

- Double-click a word or drag over text to open **Highlight**, **Add note**, and **Copy**. Copy also works via **Ctrl+C** or **⌘C**, or by right-clicking the selection and choosing **Copy**. Click outside the popup to dismiss it. Click an existing highlight to reopen its note. The margin panel can move to either side. **Page note** can reference any page, including an image-only scan. Text selection requires a selectable PDF text layer.
- Open **All notes** from the deck sidebar or **Margin notes** to review the collection’s notes, highlights, and diagram captures by deck and page. Choose the page number to jump back to the source. In **Margin notes**, choose **Open** for the collection overview or **Open in new tab** for the complete collection with each source slide alongside its notes. **Open slide** returns to that slide in the original reader tab. Click a captured diagram in any notes view to zoom or enter fullscreen.
- In **Margin notes**, choose the **Capture diagram** button and drag a rectangle around a diagram on one page. Folio saves the crop in a note with space for your comments. Press **Esc** to cancel.

---

### Progress and timers

- Under **Settings**, choose **Cumulative** to count through the furthest page reached across decks or **Pages read only** to count recorded reads. The progress pill opens your study timers and estimated time to completion.
- Use **Pause timer** in the expanded progress pill or the pause icon in the header to take a break. Both controls stay in sync, and paused time is excluded from the estimate. Click outside the expanded pill to collapse it.
- Use **Reset progress** in the deck sidebar or expanded progress pill to clear both progress counts for the current collection. Your reading position, study time, bookmarks, and notes are kept.
- The estimate updates once a second while progress details are open and once a minute while they are closed in the visible reader. It uses focused time on completed pages and the share of elapsed time spent reading. The per-page timer pauses when you switch away from Folio. Elapsed time continues while the collection is open in the reader. Folio saves both clocks when you reopen the collection. Use **Reset clock** in the expanded progress pill to clear its timers and restart the estimate while keeping your reading progress, notes, and bookmarks.

---

### Spotify

- Play music in the Spotify desktop app to see the album art, track, artist, and controls between **Settings** and the theme toggle. When playback stops, the music icon opens a small status menu with **Resume Spotify** when available. The player moves beside **Expand header** when the header is collapsed. On Linux this uses the Spotify desktop app’s MPRIS session. The AppImage uses the system Python’s PyGObject bindings for Spotify controls. If those bindings are missing on a Debian-based distribution, install them with `sudo apt install python3-gi`. On macOS, allow Spotify control if macOS prompts for Automation access. Windows 10 (version 1809 or later) and Windows 11 use Spotify’s system media session.
- Click the playing track or album art to open the expanded player with a larger cover, an animated ECG-style seek bar, playback controls, and volume. Drag the playhead or focus the seek bar and use the arrow keys to skip five seconds when the session supports seeking. On Windows the volume slider uses Spotify’s app volume in the Windows mixer.
- With Spotify connected in slide-only view, use the bottom-right pill to go back a track, play or pause, or skip.
- While Folio has focus, use **Alt+Shift+J** for previous track, **Alt+Shift+K** for play or pause, and **Alt+Shift+L** for next track. Use **Option** instead of Alt on macOS. Reassign these in **Settings → Hotkeys**.

---

### Appearance and controls

- Use the eye icon or **H** to hide the controls and keep scrolling through slides. Press **Esc** or **H** to show them again. The full-screen button or **F** switches full screen independently.
- Collapse the header from the top bar and restore it with **Expand header** beside **Mark read**. The deck-index toggle moves next to the page counter while the header is collapsed. In slide-only view, use the corner **×** to return to the controls.
- On macOS, use the native window controls to minimize, maximize, and close Folio. On Windows and in the Linux AppImage, use the Folio header controls and drag an empty area of the header to move the window. The Linux source and Debian launchers also offer header controls on X11 or XWayland when `wmctrl` and `xprop` are installed.
- Press **+ / −** or use the toolbar zoom buttons. You can also pinch over a slide on builds with gesture support. **Alt+0** fits the page to the available width. **Settings → Hotkeys** lets you reassign shortcuts and restore defaults. By default, **Alt+↑ / ↓** navigates pages and **Alt+I** toggles the deck index.
- Choose a theme such as **Cocoa & Parchment**, **Lavender Hush**, or **Moonlit Denim** under **Settings → Appearance**. Switch between light and dark from Settings or the header while keeping your selected theme. Many palettes are adapted from VS Code’s built-in themes, with a Folio-designed counterpart where the source ships only one mode. The half-filled circle beside the zoom controls switches the slide content independently. [VS Code built-in theme source](https://github.com/microsoft/vscode/tree/main/extensions)

---

## Data and troubleshooting

Folio autosaves notes, highlights, bookmarks, tab display names, reading time, progress, and the last page. The study database is named `study.sqlite`.

| System | Data folder |
| --- | --- |
| Windows | `%LOCALAPPDATA%\Folio` |
| macOS | `~/Library/Application Support/Folio` |
| Linux | `${XDG_DATA_HOME:-~/.local/share}/folio-reader` |

Use **Export notes** for a Markdown copy of your notes. To back up the entire database, close Folio and copy `study.sqlite` from the data folder.

If a PowerPoint file fails to convert, check that LibreOffice Impress can open it. Folio detects standard LibreOffice installations. For a custom installation, set `FOLIO_LIBREOFFICE` to the full path of the `soffice` executable, or `soffice.com` on Windows. [LibreOffice command-line guide](https://help.libreoffice.org/latest/en-GB/text/shared/guide/start_parameters.html)

---

## Build Linux packages locally

On an x86-64 Debian-based build machine, install the system dependencies listed in the [Linux build workflow](.github/workflows/linux-appimage.yml). Create a Python 3.12 virtual environment and install the same packaging dependencies as CI:

```sh
python3.12 -m venv .venv
. .venv/bin/activate
python -m pip install --only-binary=:all: -r requirements.txt 'PySide6==6.10.2' 'pyinstaller>=6,<7'
```

From the repository root, run both commands with the version you want to keep:

```sh
FOLIO_BUILD_PYTHON=python bash packaging/build-appimage.sh 1.3.47
sh packaging/build-deb.sh 1.3.47
```

Both packages go to `dist/`. Different version numbers produce separate files. The AppImage build downloads LibreOffice and AppImage tooling, and GitHub Actions uses the same scripts. Tagged builds publish the packages to the matching GitHub release.

---

## Development checks

Run `python -m unittest discover -s tests -v` and `node --check ui/app.js` from the project root. The GitHub Actions workflow runs the shared checks on Linux, macOS, and Windows. To test a packaged change, also launch Folio on the target OS and open a PDF and a PowerPoint deck.
