#!/bin/sh
set -eu

version=${1:?Usage: build-deb.sh VERSION [OUTPUT_DIRECTORY]}
case "$version" in
    *[!0-9.]* | .* | *..* | *.) echo "Expected a numeric Folio version." >&2; exit 1 ;;
esac
output=${2:-dist}
root=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
stage=$(mktemp -d)
trap 'rm -rf -- "$stage"' EXIT
chmod 755 "$stage"

app="$stage/usr/lib/folio-reader"
icon=io.folioreader.Folio
install -d "$app/ui" "$stage/DEBIAN" "$stage/usr/bin" \
    "$stage/usr/share/applications" "$stage/usr/share/icons/hicolor/scalable/apps" \
    "$stage/usr/share/doc/folio-reader"
install -m 755 "$root/Folio" "$app/Folio"
install -m 644 "$root/"*.py "$app/"
install -m 644 "$root/ui/"* "$app/ui/"
printf '%s\n' "$version" > "$app/version.txt"
install -m 644 "$root/ui/icon.svg" "$stage/usr/share/icons/hicolor/scalable/apps/$icon.svg"
install -m 644 "$root/README.md" "$stage/usr/share/doc/folio-reader/README.md"
ln -s ../lib/folio-reader/Folio "$stage/usr/bin/folio-reader"

cat > "$stage/usr/share/applications/$icon.desktop" <<'DESKTOP'
[Desktop Entry]
Type=Application
Name=Folio
Comment=Read and annotate study decks
Exec=/usr/bin/folio-reader %U
TryExec=/usr/bin/folio-reader
Icon=io.folioreader.Folio
Terminal=false
Categories=Office;Viewer;
MimeType=application/pdf;application/vnd.openxmlformats-officedocument.presentationml.presentation;application/vnd.ms-powerpoint;x-scheme-handler/folio-reader;
StartupNotify=true
StartupWMClass=io.folioreader.Folio
DESKTOP

cat > "$stage/DEBIAN/control" <<CONTROL
Package: folio-reader
Version: $version
Section: office
Priority: optional
Architecture: all
Maintainer: Folio Reader
Depends: python3, python3-gi, gir1.2-gtk-3.0, gir1.2-webkit2-4.1, poppler-utils, libreoffice-impress, zenity, python3-cryptography, python3-qrcode
Recommends: wmctrl, x11-utils, pkexec | policykit-1
Description: Local study reader for PDFs and PowerPoint decks
 Folio is a desktop reader with ordered deck collections, continuous scrolling,
 margin notes, text highlights, a focus timer, and study progress.
CONTROL

desktop_file="$stage/usr/share/applications/$icon.desktop"
chmod 644 "$desktop_file" "$stage/DEBIAN/control"
if command -v desktop-file-validate >/dev/null 2>&1; then
    desktop-file-validate "$desktop_file"
fi
mkdir -p "$output"
dpkg-deb --root-owner-group --build "$stage" "$output/folio-reader_${version}_all.deb"
