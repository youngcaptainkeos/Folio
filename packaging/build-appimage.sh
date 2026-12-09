#!/usr/bin/env bash
set -euo pipefail

version=${1:?Usage: build-appimage.sh VERSION [OUTPUT_DIRECTORY]}
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "Expected a version such as 1.3.47." >&2; exit 1; }
[[ "$(uname -m)" == x86_64 ]] || { echo "This build targets Linux x86-64." >&2; exit 1; }
output=$(realpath -m -- "${2:-dist}")
mkdir -p "$output"
root=$(cd -- "$(dirname -- "$0")/.." && pwd)
cd "$root"
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
python=${FOLIO_BUILD_PYTHON:-python3}

"$python" packaging/make_icons.py
printf 'import faulthandler\nfaulthandler.enable()\n' > "$work/folio_diagnostics.py"
printf '%s\n' "$version" > "$work/version.txt"
"$python" -m PyInstaller --noconfirm --name Folio --onedir --distpath "$work/dist" --workpath "$work/pyinstaller" --specpath "$work" \
  --runtime-hook "$work/folio_diagnostics.py" --add-data "$work/version.txt:." --add-data "$root/spotify.py:." --add-data "$root/ui:ui" --add-data "$root/build/icons/folio.png:ui" "$root/qt_desktop.py"

archive=libreoffice/stable/26.8.3/deb/x86_64/LibreOffice_26.8.3_Linux_x86-64_deb.tar.gz
checksum=e7cd3538e85818ff9dd9bb65386769fde927011242aace5a144989f4000dcabf
verified=false
for mirror in https://download.documentfoundation.org https://mirror.kumi.systems/tdf; do
  if curl -fsSL --retry 2 "$mirror/$archive" -o "$work/libreoffice.tar.gz" &&
      printf '%s  %s\n' "$checksum" "$work/libreoffice.tar.gz" | sha256sum -c -; then
    verified=true
    break
  fi
done
test "$verified" = true
mkdir "$work/lo"
tar -xf "$work/libreoffice.tar.gz" -C "$work/lo"
for package in "$work"/lo/*/DEBS/*.deb; do
  dpkg-deb -x "$package" "$work/lo-extracted"
done
mkdir -p "$work/AppDir"/usr
mv "$work/dist/Folio" "$work/AppDir"/usr/folio
# Desktop plugins and graphics drivers load host GLib and C++ interfaces.
# Shipping older copies can hide newer symbols required by those modules.
find "$work/AppDir"/usr/folio/_internal -maxdepth 1 \
  \( -name 'libstdc++.so.6*' -o -name 'libglib-2.0.so.0*' -o -name 'libgio-2.0.so.0*' \
  -o -name 'libgobject-2.0.so.0*' -o -name 'libgmodule-2.0.so.0*' -o -name 'libgthread-2.0.so.0*' \) -delete
for package in libxcb-{cursor0,icccm4,image0,keysyms1,render-util0,xkb1,xinput0,shape0,util1} libxkbcommon-x11-0; do
  while IFS= read -r library; do
    cp -L --no-clobber "$library" "$work/AppDir"/usr/folio/_internal/
  done < <(dpkg-query -L "$package" | grep -E '/lib/.*\.so\.[0-9]+$')
done
plugin="$(find "$work/AppDir"/usr/folio -name libqxcb.so -print -quit)"
test -n "$plugin"
LD_LIBRARY_PATH="$work/AppDir/usr/folio/_internal" ldd "$plugin" | tee "$work/xcb-libraries"
if grep -F 'not found' "$work/xcb-libraries"; then exit 1; fi
mv "$work"/lo-extracted/opt/libreoffice* "$work/AppDir"/usr/folio/LibreOffice
test -x "$work/AppDir"/usr/folio/LibreOffice/program/soffice
cp build/icons/folio.png "$work/AppDir"/io.folioreader.Folio.png
cat > "$work/AppDir"/io.folioreader.Folio.desktop <<'DESKTOP'
[Desktop Entry]
Type=Application
Name=Folio
Exec=Folio %U
Icon=io.folioreader.Folio
Categories=Office;Viewer;
MimeType=application/pdf;application/vnd.ms-powerpoint;application/vnd.openxmlformats-officedocument.presentationml.presentation;x-scheme-handler/folio-reader;
StartupWMClass=Folio
Terminal=false
DESKTOP
install -m 755 packaging/install-appimage.sh "$work/AppDir"/install-appimage.sh
cat > "$work/AppDir"/AppRun <<'LAUNCHER'
#!/bin/sh
app_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
if [ "${1:-}" = "--install" ]; then
  exec "$app_dir/install-appimage.sh" "${APPIMAGE:?Run --install on the AppImage file}" "$app_dir/io.folioreader.Folio.png"
fi
exec "$app_dir/usr/folio/Folio" "$@"
LAUNCHER
chmod +x "$work/AppDir"/AppRun
curl -fsSL --retry 3 \
  https://github.com/AppImage/appimagetool/releases/download/continuous/appimagetool-x86_64.AppImage \
  -o "$work/appimagetool"
chmod +x "$work/appimagetool"
ARCH=x86_64 "$work/appimagetool" --appimage-extract-and-run --no-appstream \
  "$work/AppDir" "$output/Folio_${version}_Linux_x86_64.AppImage"
