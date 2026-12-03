# Accessibility in Folio

Folio aims to make the desktop study workflow usable with a keyboard and with different zoom, theme, and display preferences.

## Using the reader

Folio supports keyboard navigation between pages, zoom and fit controls, and configurable hotkeys under **Settings → Hotkeys**. The [README](README.md#features) lists the shortcuts and theme controls. Folio is available on Windows, macOS, and Linux. Assistive technology behavior can vary with the operating system and the desktop engine in use.

Turn on **Settings → Accessibility → Dyslexia-friendly mode** to use OpenDyslexic throughout Folio and read extractable document text with wider spacing. Use **Original PDF** in the reader toolbar to see diagrams, tables, and the page layout. Folio remembers the setting on your device. The bundled OpenDyslexic typeface is by Abelardo Gonzalez and is distributed with its [license notices](ui/OpenDyslexic-LICENSE.txt).

## Known limitations

Reading text follows the document’s extracted text order. Complex slides, tables, and multicolumn pages can read out of order or lose formatting. Pages with no extractable text stay in their original image view. Images and captured diagrams keep their original lettering. Screen-reader support has not been fully audited across platforms.

## Report an accessibility barrier

Use the [accessibility issue template](https://github.com/youngcaptainkeos/Folio/issues/new?template=accessibility.md). Include your Folio version, operating system, input method or assistive technology, and the task you were trying to complete. Include a shareable sample if the barrier depends on a document.
