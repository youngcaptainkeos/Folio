# Folio

Folio is a desktop reader for studying PDFs and PowerPoint decks on Linux, macOS, and Windows. Open a folder to read its decks in order, or open individual documents in separate tabs. Your reading progress, bookmarks, and notes are saved on your computer.

**Install** · [Windows](#windows) · [macOS](#macos) · [Linux](#linux) · [Updating](#updating) · [Uninstall](#uninstall)

**Features** · [Reading and navigation](#reading-and-navigation) · [Notes and diagrams](#notes-and-diagrams) · [Progress and timers](#progress-and-timers) · [Spotify](#spotify) · [Appearance and controls](#appearance-and-controls)

[Data and troubleshooting](#data-and-troubleshooting) · [Development checks](#development-checks)

---

## Install

Get the installers from [Folio releases on GitHub](https://github.com/youngcaptainkeos/Folio/releases). Starting with Folio 1.3.45, the Windows and macOS installers include Python and LibreOffice for offline PowerPoint conversion.

---

### Windows

1. Download the Windows `Setup.exe` from the release assets.
2. Double-click the downloaded file and follow the setup prompts.
3. Open the **Start menu**, search for **Folio**, and launch it.

Windows may show a publisher warning because the installer is unsigned.

---

### macOS

1. Open **Apple menu → About This Mac** and check the chip or processor. Download the `macOS_arm64.dmg` asset for an Apple M-series chip, or the `macOS_x86_64.dmg` asset for an Intel processor.
2. Open the downloaded `.dmg` and drag **Folio** into **Applications**.
3. Open **Folio** from **Applications** or Spotlight.

The app is not Apple-notarized. If macOS blocks the first launch, review [Apple’s guidance on opening apps safely](https://support.apple.com/102445) and confirm that you downloaded it from the Folio GitHub release.

---

### Linux

**Choose one method.** Each option below is a complete way to start using Folio on Linux.

| Method | When to use it |
| --- | --- |
| [1. Run the AppImage](#1-run-the-appimage) | Launch Folio from a single downloadable file. |
| [2. Install the Debian package](#2-install-the-debian-package) | Install on a Debian-based distribution and add Folio to your applications menu. |
| [3. Install from GitHub source](#3-install-from-github-source) | Install directly from the repository on a Debian-based distribution. |

[Find Folio in your applications menu](#find-folio-in-your-applications-menu)

#### 1. Run the AppImage

Download the Linux `AppImage` from the [release assets](https://github.com/youngcaptainkeos/Folio/releases). If you downloaded a ZIP from GitHub Actions, extract it and open the folder containing the AppImage. In your file manager, open a terminal **in that folder**. The folder name and location can vary.

```sh
chmod +x ./Folio_*_Linux_x86_64.AppImage
./Folio_*_Linux_x86_64.AppImage --install
```

Keep one Folio AppImage in that folder when using the wildcard. The install command copies it to a stable location and adds **Folio** with its icon to your applications menu. Repeat the same command with a newer download to update. Your study data lives separately.

For the earlier 1.3.47 **test build** without `--install`, download [install-appimage.sh](https://raw.githubusercontent.com/youngcaptainkeos/Folio/main/packaging/install-appimage.sh) into the same folder and run `sh ./install-appimage.sh ./Folio_*_Linux_x86_64.AppImage`.

To run portably, double-click the executable AppImage instead. It includes the desktop runtime and offline PowerPoint converter. If FUSE is unavailable, add `--appimage-extract-and-run` before `--install` for integration, or use that flag alone to launch.

#### 2. Install the Debian package

**On Debian-based distributions**, download the `.deb` from the [release assets](https://github.com/youngcaptainkeos/Folio/releases). Open it in your software installer, or open a terminal in the download folder and run:

```sh
sudo apt install ./folio-reader_VERSION_all.deb
```

Replace `VERSION` with the version shown in your downloaded filename. Installing through `apt` also installs Impress for PowerPoint support.

#### 3. Install from GitHub source

On Debian-based distributions, install the system dependencies, clone the repository, and register Folio in your applications menu:

```sh
sudo apt update
sudo apt install git python3 python3-gi gir1.2-gtk-3.0 gir1.2-webkit2-4.1 poppler-utils zenity wmctrl x11-utils libreoffice-impress
git clone https://github.com/youngcaptainkeos/Folio.git
cd Folio
./Folio --install
```

Folio uses an installed Chrome, Brave, or Chromium when available and falls back to GTK and WebKitGTK.

#### Find Folio in your applications menu

After installing the AppImage, the `.deb`, or the source launcher, open your applications menu and search for **Folio**. All three install a launcher with the Folio icon.

- **Missing entry or generic icon:** Sign out and back in to refresh your desktop's application and icon caches. If you pinned an older Folio shortcut, unpin it and pin the newly installed **Folio** entry.
- **Old source install taking priority:** If you used `./Folio --install` before installing the `.deb`, a per-user launcher may take precedence. Move the old launcher out of the applications folder, then sign out and back in. This only moves a shortcut.

  ```sh
  launcher="${XDG_DATA_HOME:-$HOME/.local/share}/applications/io.folioreader.Folio.desktop"
  if [ -f "$launcher" ]; then
    mv -i -- "$launcher" "$HOME/Folio-old-launcher.desktop"
  fi
  ```



---

### Other installation details

[Run from source](#run-from-source-on-windows-or-macos) · [Bundled PowerPoint converter](#bundled-powerpoint-converter)

#### Run from source on Windows or macOS

Install Python 3.12, then run `Folio.cmd` on Windows or `python3 bootstrap.py` from the Folio folder on macOS. The first run downloads the desktop dependencies. Install LibreOffice separately if you need PowerPoint support when running from source.

#### Bundled PowerPoint converter

Windows, macOS, and Linux AppImage releases include LibreOffice 26.8.3. The bundle retains LibreOffice’s license notices. [LibreOffice licenses](https://www.libreoffice.org/about-us/licenses/) · [LibreOffice 26.8.3 source archives](https://download.documentfoundation.org/libreoffice/src/26.8.3/)

### Updating

On Windows, close Folio and run the newer installer. Setup upgrades the existing installation and keeps your notes, bookmarks, and progress. On Linux, replace the older AppImage with the new one or install the newer `.deb`. On macOS, quit Folio and replace it in **Applications** with the app from the newer disk image. If you installed from Linux source, pull the latest changes and rerun `./Folio --install`.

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
