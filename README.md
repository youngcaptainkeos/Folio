# Folio

Folio is a desktop reader for studying PDFs and PowerPoint decks on Linux, macOS, and Windows. Open a folder to read its decks in order, or open individual documents in separate tabs. Your reading progress, bookmarks, and notes are saved on your computer.

**Install** · [Windows](#windows) · [macOS](#macos) · [Linux](#linux) · [Updating](#updating) · [Uninstall](#uninstall)

[Walkthrough](#walkthrough) · [Features](#features)

[Data and troubleshooting](#data-and-troubleshooting) · [Development checks](#development-checks)

[Contributing](CONTRIBUTING.md) · [Code of conduct](CODE_OF_CONDUCT.md) · [Security](SECURITY.md) · [Accessibility](ACCESSIBILITY.md)

---

## Walkthrough

See how to open a study folder, read across decks, and save your notes and progress in Folio.

https://github.com/user-attachments/assets/8a2db261-ce9b-4718-9b27-ba903bd048f5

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

**If macOS blocks the first launch**

Folio’s macOS build is distributed without Apple notarization, so macOS may show a **“Folio.app” Not Opened** warning. If Folio opens normally, you can skip these steps.

1. Confirm you downloaded the DMG from [Folio’s GitHub Releases](https://github.com/youngcaptainkeos/Folio/releases). Click **Done** on the warning.
2. Open **System Settings → Privacy & Security**. Scroll down and click **Open Anyway** for Folio. If the button is missing, try opening Folio from **Applications** again, then return to **Privacy & Security**.
3. Click **Open** to confirm. You can then launch this copy of Folio from **Applications** or Spotlight. [Apple’s instructions](https://support.apple.com/102445)

Python and the PowerPoint converter are included in version 1.3.45 and later.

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
sudo apt install git python3 python3-gi python3-cryptography python3-qrcode gir1.2-gtk-3.0 gir1.2-webkit2-4.1 poppler-utils zenity wmctrl x11-utils libreoffice-impress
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

Folio checks GitHub Releases at launch. If a newer stable version is available, it shows the release notes and offers **Update** or **Later**. You can also go to **Settings → About Folio → Check for updates**. Update downloads the package for your installation, verifies it, and installs it in place. Notes, bookmarks, progress, and preferences stay in your [study data folder](#data-and-troubleshooting).

| Install method | What to expect |
| --- | --- |
| Windows installer | Folio closes and the Setup program upgrades the same installation. Folio then reopens. |
| macOS app | Folio closes and replaces the app bundle. If it is on a disk image or you cannot write to its folder, download the new DMG and install it manually. |
| Linux AppImage | Folio replaces the AppImage you launched, including the copy in your applications menu if installed there. Close and reopen Folio to use the update. |
| Linux Debian package | Authorize the system package installer if prompted. Close and reopen Folio after installation. If the system authorization tool is unavailable, install the new `.deb` in your package manager. |
| Source checkout | Use Git to update the checkout. On Linux, rerun `./Folio --install` if you registered it in the applications menu. |

If your copy predates in-app updates, install a newer package once from [GitHub Releases](https://github.com/youngcaptainkeos/Folio/releases).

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

**Folio Web.** Open and study local PDFs in a browser. See the [web guide](web/README.md) and [desktop feature coverage](docs/folio-web-plan.md).

**Folio backups.** Use **Import backup** on Home in the web app or a desktop build with backup support. Desktop Folio copies PDFs from the backup into its local study library and restores the deck order, notes, bookmarks, and reading progress. Open the decks sidebar to export a collection as a .folio file.

**Android preview.** Read PDFs offline and send a copy or sync study progress from desktop using **Nearby**. See the [Android preview guide](android/README.md) for installation and pairing and [Nearby troubleshooting](docs/nearby-troubleshooting.md) for firewall and port instructions.

| | |
| --- | --- |
| **Read** | Open PDFs, PowerPoint decks, or entire study folders. Switch tabs, search text, bookmark pages, and rewind to your previous spot. |
| **Annotate** | Highlight text, write margin notes, and capture diagrams. Review all notes alongside their source slides. |
| **Track progress** | See pages read, study time, and an estimated finish time. Pause from the toolbar or progress panel. |
| **Customize** | Choose a theme, read in two-page spreads, zoom, or hide the controls for slide-only reading. |
| **Play music** | Control the Spotify desktop app from the toolbar or slide-only view. |

<details>
<summary>Shortcuts and feature details</summary>

- **Navigation:** Drag open tabs to reorder them, or focus a tab and use **Alt+Shift+← / →** (Option on macOS). Arrow keys move through pages, **B** bookmarks, and **Ctrl+F** or **⌘F** searches selectable text. The page field jumps across decks, and **Rewind me** restores your earlier page, scroll position, and zoom.
- **Notes:** Select text for **Highlight**, **Add note**, or **Copy**. Use **Page note** on scans. **Capture diagram** saves part of a slide, and **All notes → Open in new tab** shows slides beside their notes. Click a captured diagram to zoom or go full screen.
- **Timers:** Press **K** to toggle AFK and pause or resume the study clock. **Cumulative** counts through the furthest page reached. **Pages read only** counts recorded reads. The finish estimate uses time on completed pages and the share of elapsed time spent reading. **Reset clock** clears the timers, while **Reset progress** clears reading counts.
- **View:** **H** hides controls, **F** toggles full screen, **+ / −** zoom, and **Alt+0** fits the page. Use **Settings → Hotkeys** to reassign shortcuts. The half-filled circle changes slide brightness independently of the app theme. [Theme sources](https://github.com/microsoft/vscode/tree/main/extensions)
- **Spotify:** Start playback in the Spotify desktop app, then click its artwork in Folio for playback, seek, and volume controls. **Alt+Shift+J / K / L** control previous, play or pause, and next. Use **Option** on macOS. macOS may prompt for Automation access. On Debian-based systems, the AppImage needs `python3-gi` for Spotify integration.

</details>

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
