# Folio for Android

The Android preview reads PDFs offline and saves notes, bookmarks, and reading progress on the device. Open a PDF or a folder of PDFs through the system file picker. Folio keeps an app-private copy, so moving the originals leaves the library intact. Scroll vertically to read a PDF and tap the page counter to jump to a page. Use **Decks** to switch files in a study folder. Appearance and default zoom are under **Settings**. Try the guided tour to practice on the bundled sample slides.

## Nearby

1. Put your desktop and phone on the same Wi-Fi network or hotspot.
2. Open a PDF on desktop Folio and select the phone icon beside **Settings**. Check individual decks or choose **Select all** for the open tab. Choose **Send files** to share PDF copies, or **Sync files and notes** to also exchange text notes, highlights, bookmarks, read marks, and the last page. PowerPoint decks are sent as PDFs.
3. In Android Folio, tap the phone icon beside **Settings**, then **Scan QR**. Allow camera access when prompted. You can also copy the pairing code from desktop Folio and paste it on Android. Confirm the transfer. A single-deck code expires in five minutes. A multi-deck code expires in fifteen minutes.

Folio uses an encrypted local connection and checks the PDF's SHA-256 digest before opening it. PDFs with identical content are transferred only once. The first sync combines study data. Later syncs use the last shared state to apply edits and removals. Desktop changes win if both devices changed the same item differently. Captured diagrams and study timers stay on the device where they were created.

Keep the Nearby dialog open on the desktop during the transfer. It shows the desktop addresses and port used for pairing. If Linux reports a Wi-Fi address but Android still can’t connect, try connecting the Linux computer to the phone’s hotspot. Guest Wi-Fi and a desktop firewall can block traffic between devices. No Folio account or online storage is used.

On Linux, if your firewall blocks Nearby, open **Nearby → Connection settings** and enter the port already allowed by your firewall. Folio remembers your choice when you start a transfer. The firewall rule can be limited to your phone’s Wi-Fi IP on the desktop’s LAN interface.

## Build

Build the preview with JDK 17, Gradle 8.7, and Android SDK Platform 34:

```sh
gradle -p android :app:assembleDebug
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
```

Run these commands from the repository root. The preview supports Android 8.0 and later. GitHub Actions also builds a debug APK. Debug APKs are for testing and a stable distribution needs a release signing key.
