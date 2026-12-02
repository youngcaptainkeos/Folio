"""Platform locations for Folio data, cache, and LibreOffice."""
import os
from pathlib import Path
import shutil
import sys
import webbrowser


def open_creator_profile():
    return webbrowser.open("https://github.com/youngcaptainkeos", new=2)


def study_directories():
    home = Path.home()
    if sys.platform == "win32":
        data = Path(os.environ.get("LOCALAPPDATA") or home / "AppData" / "Local") / "Folio"
        cache = data / "Cache"
    elif sys.platform == "darwin":
        data = home / "Library" / "Application Support" / "Folio"
        cache = home / "Library" / "Caches" / "Folio"
    else:
        data = Path(os.environ.get("XDG_DATA_HOME") or home / ".local" / "share") / "folio-reader"
        cache = Path(os.environ.get("XDG_CACHE_HOME") or home / ".cache") / "folio-reader"
    return (Path(os.environ.get("FOLIO_DATA_DIR") or data).expanduser().resolve(),
            Path(os.environ.get("FOLIO_CACHE_DIR") or cache).expanduser().resolve())


def find_libreoffice():
    override = os.environ.get("FOLIO_LIBREOFFICE")
    if override:
        return shutil.which(override)
    if getattr(sys, "frozen", False):
        app_dir = Path(sys.executable).resolve().parent
        bundled = {
            "linux": app_dir / "LibreOffice" / "program" / "soffice",
            "win32": app_dir / "LibreOffice" / "program" / "soffice.com",
            "darwin": app_dir.parent / "Helpers" / "LibreOffice.app" / "Contents" / "MacOS" / "soffice",
        }.get(sys.platform)
        if bundled and bundled.is_file():
            return str(bundled)
    for name in ("libreoffice", "soffice.com", "soffice"):
        if executable := shutil.which(name):
            return executable
    if sys.platform == "darwin":
        paths = [root / "LibreOffice.app" / "Contents" / "MacOS" / "soffice"
                 for root in (Path("/Applications"), Path.home() / "Applications")]
    elif sys.platform == "win32":
        roots = (os.environ.get(key) for key in ("ProgramW6432", "ProgramFiles", "ProgramFiles(x86)", "LOCALAPPDATA"))
        paths = [Path(root) / "LibreOffice" / "program" / "soffice.com" for root in roots if root]
    else:
        paths = []
    return next((str(path) for path in paths if path.is_file()), None)
