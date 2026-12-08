# Folio for Android

The Android preview reads PDFs offline and saves notes, bookmarks, and reading progress on the device. Open a PDF or a folder of PDFs through the system file picker. Folio keeps an app-private copy, so moving the originals leaves the library intact. Scroll vertically through the PDFs in a study folder. Pinch to zoom, tap the page counter in the bottom bar to jump within the current deck, or open **Decks** to jump to another deck. **Bookmarks** opens a list of saved pages and lets you bookmark the current page. Appearance and default zoom are under **Settings**. Try the guided tour to practice on the bundled sample slides.

Download **Android APK** from [Folio releases](https://github.com/youngcaptainkeos/Folio/releases/latest). It appears on Android as **Folio**. If you already have **Folio Test**, install the APK over it to keep your library, notes, and bookmarks.

## Nearby

1. Put your desktop and phone on the same Wi-Fi network or hotspot.
2. On the desktop, open a PDF and tap the phone icon beside **Settings**. Select the decks and choose **Send to phone**. To send in the other direction, choose **Receive from phone** on the desktop and pick a destination folder.
3. In Android Folio, tap the phone icon and choose **Scan QR**, or paste the pairing code. Confirm the incoming decks or choose a PDF from your phone’s Folio library to send.

Nearby includes notes, diagram captures, highlights, bookmarks, read marks, and the last page automatically. PowerPoint decks are sent as PDFs. The connection is encrypted and verifies the PDF’s SHA-256 digest. Folio reuses an identical PDF in the destination folder and gives a different file a unique name. After receiving on desktop, choose **Open received PDF** to start reading.

The first sync combines study data. Later syncs use the last shared state to apply edits and removals. Desktop changes win when both devices change the same item differently. Study timers stay on each device.

Transfers continue while the desktop app is running. You can close the Nearby panel and open it again to check progress or cancel. The desktop header shows progress while Nearby is closed. Select the transfer indicator to reopen the panel. Nearby reuses TCP port 38221 by default. If Linux reports a Wi-Fi address but Android still can’t connect, try connecting the Linux computer to the phone’s hotspot. Guest Wi-Fi and a desktop firewall can block traffic between devices. No Folio account or online storage is used.

On Linux with UFW, open **Nearby → Connection settings**, enter your phone’s Wi-Fi IP, and choose **Allow this phone through UFW**. Approve the system administrator prompt. Folio remembers the port and adds a rule scoped to that phone address and the desktop’s local interface. If you already allowed a port, enter it in **Fixed port** and start a transfer to save it.

For connection errors, open **Nearby → Having trouble connecting?** in desktop Folio or read the [Nearby troubleshooting guide](../docs/nearby-troubleshooting.md).

## Build

Build the preview with JDK 17, Gradle 8.7, and Android SDK Platform 34:

```sh
gradle -p android :app:assembleDebug
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
```

Run these commands from the repository root. The preview supports Android 8.0 and later. GitHub Actions also builds a debug APK. Debug APKs are for testing and a stable distribution needs a release signing key.
