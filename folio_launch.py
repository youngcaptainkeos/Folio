"""Resolve a browser export from the user's Downloads folder."""
from pathlib import Path
import re
import time
from urllib.parse import urlsplit
from urllib.request import url2pathname

_SCHEME = "folio-reader://"
_TRANSFER = re.compile(r"folio-reader://open/([0-9a-f]{32})/([1-9][0-9]{0,15})")
MISSING_BACKUP = {"message": "Open the downloaded .folio file with Import backup."}


def is_launch_url(source):
    return isinstance(source, str) and source.lower().startswith(_SCHEME)


def file_launch_path(source):
    if source.lower().startswith("file://"):
        url = urlsplit(source)
        if url.netloc not in ("", "localhost"):
            raise ValueError("Folio can open local file links only.")
        return url2pathname(url.path)
    return source


def browser_backup(source, downloads):
    """Return the exact filename and size provided by Folio Web."""
    if source in (_SCHEME + "open", _SCHEME + "open/"):
        return None
    match = _TRANSFER.fullmatch(source)
    if not match:
        raise ValueError("This Folio launch link is invalid.")
    token, size = match.groups()
    return Path(downloads) / f"Folio-{token}.folio", int(size)


def backup_selection(backup):
    path, size = backup
    try:
        if not path.is_symlink() and path.is_file() and path.stat().st_size == size:
            return {"path": str(path), "kind": "file"}
    except OSError:
        pass
    return None


def wait_for_backup(source, downloads):
    backup = browser_backup(source, downloads)
    if not backup:
        return None
    deadline = time.monotonic() + 15
    while time.monotonic() < deadline:
        if selection := backup_selection(backup):
            return selection
        time.sleep(0.25)
    return MISSING_BACKUP
