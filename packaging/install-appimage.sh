#!/bin/sh
# Register a downloaded Folio AppImage for the current Linux user.
set -eu
source=$(realpath -- "${1:?Usage: install-appimage.sh /path/to/Folio.AppImage}")
test -f "$source"
data_dir=${XDG_DATA_HOME:-"$HOME/.local/share"}
app_dir="$data_dir/folio-appimage"
launcher="$data_dir/applications/io.folioreader.Folio.desktop"
app="$app_dir/Folio.AppImage"
icon="$app_dir/folio.png"
mkdir -p "$app_dir" "$data_dir/applications"
work=$(mktemp -d "$app_dir/install.XXXXXX")
trap 'rm -rf -- "$work"' EXIT
install -m 755 "$source" "$work/Folio.AppImage"
if [ "$#" -ge 2 ]; then
    install -m 644 "$2" "$work/folio.png"
else
    (cd "$work" && ./Folio.AppImage --appimage-extract io.folioreader.Folio.png >/dev/null)
    install -m 644 "$work/squashfs-root/io.folioreader.Folio.png" "$work/folio.png"
fi

# Escape the Exec field for desktop-entry string and argument parsing.
exec_path=$(printf '%s' "$app" | sed 's/\\/\\\\\\\\/g; s/["$`]/\\\\&/g; s/%/%%/g')
icon_path=$(printf '%s' "$icon" | sed 's/\\/\\\\/g')
cat > "$work/Folio.desktop" <<DESKTOP
[Desktop Entry]
Type=Application
Name=Folio
Comment=Read and annotate study decks
Exec="$exec_path" %U
Icon=$icon_path
Terminal=false
Categories=Office;Viewer;
MimeType=x-scheme-handler/folio-reader;
StartupWMClass=Folio
DESKTOP
mv -f -- "$work/Folio.AppImage" "$app"
mv -f -- "$work/folio.png" "$icon"
install -m 644 "$work/Folio.desktop" "$launcher"
if command -v update-desktop-database >/dev/null 2>&1; then
    update-desktop-database "$data_dir/applications"
fi
if command -v xdg-mime >/dev/null 2>&1; then
    xdg-mime default io.folioreader.Folio.desktop x-scheme-handler/folio-reader || true
fi
printf '%s\n' 'Folio is ready in your applications menu.'
