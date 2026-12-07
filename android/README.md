# Folio for Android

The Android preview reads PDFs offline and saves notes, bookmarks, and reading progress on the device. Import a PDF through the system file picker. Folio keeps an app-private copy, so moving the original file leaves the library intact.

## Nearby

1. Put your desktop and phone on the same Wi-Fi network or hotspot.
2. Open a PDF on desktop Folio and select **Nearby**. Choose **Send PDF only** to share a copy, or **Sync PDF and notes** to also exchange text notes, highlights, bookmarks, read marks, and the last page.
3. On Android, open **Nearby**, scan the code or paste it, then confirm the transfer. The code expires in five minutes. Repeat this step next time you want to sync.

Folio uses an encrypted local connection and checks the PDF's SHA-256 digest before opening it. PDFs with identical content are transferred only once. The first sync combines study data. Later syncs use the last shared state to apply edits and removals. Desktop changes win if both devices changed the same item differently. Captured diagrams and study timers stay on the device where they were created.

Transfers run while both apps are open. If the network keeps devices isolated, try a hotspot. No Folio account or online storage is used.

## Build

Build the preview with JDK 17, Gradle 8.7, and Android SDK Platform 34:

```sh
gradle -p android :app:assembleDebug
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
```

Run these commands from the repository root. The preview supports Android 8.0 and later. GitHub Actions also builds a debug APK. Debug APKs are for testing and a stable distribution needs a release signing key.
